import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { load } from 'cheerio'
import { opportunityState } from '../server/opportunities.js'
import { alertIdentity } from '../server/opportunity-catalog.js'
import { originKey, updateIdentity } from '../server/opportunity-identity.js'
import { readFapemigSchedule } from '../server/sources/fapemig-schedule.js'
import { createStore } from '../server/store.js'
import { translateSource } from '../server/opportunity-translation.js'

const url = 'https://fapemig.br/oportunidades/chamadas-e-editais/chamada-018-2026-hubmg-gov'
const day = date => new Date(date + 'T15:00:00Z')

test('preserva âncoras significativas e mantém o ID oficial do SIGITEC ao trocar de rota', () => {
  const asOf = '2026-12-03T12:00:00Z'
  const item = (id, url) => ({ id, code: '', title: id, statusLabel: 'Aberta', deadline: '', url, submissionsOpen: true })
  const translated = (id, items) => translateSource({ id, syncedAt: asOf, items, records: [] })
  const anchors = translated('atlas', [item('a', url + '#inscricao-a'), item('b', url + '#inscricao-b')])
  const first = translated('petrobras', [item('opportunity/27', 'https://example.test/v2/public/opportunity/27')])
  const next = translated('petrobras', [item('opportunitysigitec/27', 'https://example.test/v2/public/opportunitysigitec/27')])
  const identity = updateIdentity(updateIdentity(null, [anchors, first]), [next])
  assert.notEqual(identity.entries[originKey('atlas', 'a')].id, identity.entries[originKey('atlas', 'b')].id)
  assert.equal(identity.entries[originKey('petrobras', 'opportunity/27')].id,
    identity.entries[originKey('petrobras', 'opportunitysigitec/27')].id)
})

test('cronograma oficial conserva cancelamento e rejeita data ou hora inexistente', () => {
  const item = { id: 'a', title: 'Chamada cancelada', statusLabel: 'Cancelada', url, deadline: '2026-12-22T99:00:00Z' }
  const source = translateSource({ id: 'atlas', items: [item], records: [{ id: 'a', participation: {
    officialUrl: url, timeline: [{ type: 'submission', label: 'Envio', start: '2026-02-30T10:00:00Z', end: '2026-12-22T99:00:00Z' }],
  } }] })
  const facts = source.translation.a
  assert.equal(facts.timeline[0].start, null)
  assert.equal(facts.timeline[0].end, null)
  assert.equal(opportunityState(facts, day('2026-12-10')).status, 'cancelled')
})

test('republicações mantêm identidade e autorização com ou sem cronograma oficial', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'radar-opportunity-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const html = load(['envio da proposta ao Órgão Demandante', 'resposta do Órgão Demandante', 'submissão na FAPEMIG']
    .map((label, index) => '<section><h3>Prazo de ' + label + '</h3><p>Até ' + [11, 18, 23][index] + '/12/2026.</p></section>').join(''))
  const schedule = readFapemigSchedule(html, url)
  assert.equal(schedule.timeline.length, 3)
  assert.equal(readFapemigSchedule(html, 'https://example.test/'), null)
  const initial = {
    fomenta: [{ id: 'abc', title: 'HubMG Gov', deadline: '2026-12-09', summary: 'Resumo FomentaBR' }],
    atlas: [{ id: '002', title: 'HubMG Gov · edital 18/2026', deadline: '2026-12-23', objective: 'Descrição do Atlas' }],
  }
  const collectors = Object.keys(initial).map(id => ({
    id, name: id, url,
    async collect() {
      const items = initial[id].map(item => ({ code: '', objective: '', statusLabel: 'Aberta',
        submissionsOpen: true, url: url + (id === 'atlas' ? '?utm_source=atlas' : ''), ...item }))
      return { items, records: initial[id] }
    },
  }))
  const store = createStore({ directory, collectors, storage: null })
  await store.sync('fomenta')
  let snapshot = await store.read()
  const [first] = store.opportunities(snapshot, ['fomenta']).items
  await store.sync('atlas')
  snapshot = await store.read()
  const [conflicted, duplicate] = store.opportunities(snapshot, ['fomenta', 'atlas']).items
  assert.equal(duplicate, undefined)
  assert.equal(conflicted.id, first.id)
  assert.equal(opportunityState(conflicted, day('2026-12-08')).status, 'unknown')

  initial.atlas[0].participation = schedule
  await store.sync('atlas')
  const restarted = createStore({ directory, collectors, storage: null })
  snapshot = await restarted.read()
  const [resolved] = restarted.opportunities(snapshot, ['fomenta', 'atlas']).items
  assert.deepEqual(opportunityState(resolved, day('2026-12-11')), { status: 'open', deadline: '2026-12-11' })
  assert.equal(opportunityState(resolved, day('2026-12-12')).status, 'inProgress')
  assert.equal(opportunityState(resolved, day('2026-12-24')).status, 'closed')
  assert.equal(resolved.origins.find(origin => origin.collectorId === 'fomenta').reportedDeadline, '2026-12-09')
  const [scoped] = restarted.opportunities(snapshot, ['fomenta']).items
  assert.equal(scoped.id, resolved.id)
  assert.equal(scoped.description, null)
  assert.equal(scoped.scheduleSource, null)
  assert.deepEqual(scoped.sourceIds, ['fomenta'])
  const exported = restarted.exportSnapshot(snapshot, ['fomenta'])
  assert.deepEqual(Object.keys(exported.opportunityIdentity.entries), [originKey('fomenta', 'abc')])
  assert.equal(alertIdentity(snapshot)[originKey('atlas', '002')], first.id)
  initial.fomenta = []
  await restarted.sync('fomenta')
  assert.equal(restarted.opportunities(await restarted.read(), ['fomenta', 'atlas']).items[0].id, first.id)
})
