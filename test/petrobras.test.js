import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { createAuth } from '../server/auth.js'
import { startServer } from '../server/index.js'
import { uniqueConnections } from '../server/petrobras-catalog.js'
import { createStore } from '../server/store.js'

test('duplicatas entre portais dão preferência ao SIGITEC e preservam chamadas distintas', () => {
  const due = '2027-01-11'
  const complete = 'Inspeção de umbilicais de serviço (downline) para intervenções em poços submarinos'
  const short = 'Inspeção de umbilicais de serviço (downline) para intervenções em poços subma...'
  const official = [
    { title: complete, deadline: due, url: 'https://example.test/a' },
    { title: 'CTPP (Coiled Tubing Propelled by PIG).', deadline: due, url: 'https://example.test/b' },
  ]
  const mirrored = [
    { title: short, deadline: '11/01/2027', url: 'https://example.test/c' },
    { title: 'CTPP (Coiled Tubing Propelled by PIG)', deadline: due, url: 'https://example.test/d' },
    { title: 'Título alternativo', deadline: '', url: official[1].url },
    { title: 'CTPP (Coiled Tubing Propelled by PIG)', deadline: '2027-02-01', url: 'https://example.test/e' },
    { title: 'Desafio publicado no Conexões', deadline: due, url: 'https://example.test/f' },
  ]
  assert.deepEqual(uniqueConnections(official, mirrored), mirrored.slice(3))
  assert.deepEqual(uniqueConnections([...official, { ...official[0], title: complete + ' em águas profundas' }], [mirrored[0]]), [mirrored[0]])
  assert.deepEqual(uniqueConnections([], mirrored), mirrored)
})

test('Petrobras reúne duas cópias, aceita preferências antigas e preserva o portal que falhou', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'radar-petrobras-'))
  const storage = { url: pathToFileURL(join(directory, 'catalog.sqlite')).href }
  const oldTime = '2026-12-01T12:00:00.000Z'
  const newTime = '2026-12-02T12:00:00.000Z'
  const item = (title, url) => ({
    id: 'opportunity/1', code: '01', title, url, objective: '', statusLabel: 'Aberta',
    deadline: '2026-12-20', submissionsOpen: true,
  })
  let failConnections = true
  const collectors = ['petrobras', 'conexoes', 'outra'].map(id => ({
    id, name: id, url: 'https://example.test/' + id,
    async collect() {
      if (id === 'conexoes' && failConnections) throw new Error('Portal indisponível para o teste')
      return { items: [item('Nova chamada ' + id, this.url)], records: ['novo'] }
    },
    async loadDetails({ item }) { return { objective: item.title } },
  }))
  const store = createStore({ directory, storage, collectors, now: () => new Date(newTime) })
  const auth = await createAuth(directory, null)
  const server = await startServer({ store, auth, sendReset: async () => {}, port: 0 })
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await rm(directory, { recursive: true, force: true })
  })
  if (!server.listening) await once(server, 'listening')
  await store.importSnapshot({ version: 2, sources: Object.fromEntries(collectors.map(({ id, name, url }) => [
    id, { id, name, url, syncedAt: oldTime, items: [item('Chamada ' + id, url)], records: ['antigo ' + id] },
  ])) })
  const { login, password } = await auth.createAdmin('petrobras@example.test', 'Teste', 'Conta-Radar-Teste-912')
  const { user, token } = await auth.login(login, password)
  await auth.setSources(user.id, ['conexoes'])
  const api = (path, options = {}) => fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
    ...options, headers: { Cookie: 'radar_session=' + token, 'Content-Type': 'application/json' },
  })

  assert.deepEqual((await (await api('session')).json()).user.sourceIds, ['petrobras'])
  assert.deepEqual((await (await api('sources?all=1')).json()).map(source => source.id), ['petrobras', 'outra'])
  const initial = await (await api('sources/petrobras')).json()
  assert.equal(initial.name, 'Petrobras')
  assert.deepEqual(initial.portals.map(portal => [portal.name, portal.syncedAt]), [
    ['SIGITEC', oldTime], ['Conexões para Inovação', oldTime],
  ])
  assert.deepEqual(initial.items.map(({ id, portalId }) => [id, portalId]), [
    ['opportunity/1', 'petrobras'], ['conexoes/opportunity/1', 'conexoes'],
  ])
  assert.deepEqual(await (await api('sources/conexoes')).json(), initial)
  const listing = await (await api('opportunities')).json()
  assert.deepEqual(listing.sources.map(source => source.name), ['Petrobras'])
  assert.deepEqual(listing.items.map(item => item.sourceId), ['petrobras', 'petrobras'])
  const { details } = await (await api('sources/petrobras/details?item=conexoes%2Fopportunity%2F1')).json()
  assert.equal(details.objective, 'Chamada conexoes')
  assert.deepEqual((await (await api('profile/sources', {
    method: 'PUT', body: JSON.stringify({ sourceIds: ['petrobras', 'conexoes'] }),
  })).json()).user.sourceIds, ['petrobras'])

  const sync = await (await api('sync?summary=1', { method: 'POST' })).json()
  assert.equal(sync.updated, 1)
  assert.deepEqual(sync.updatedSourceIds, ['petrobras'])
  assert.deepEqual(sync.failedSources.map(source => source.id), ['conexoes'])
  const backup = await (await api('backup')).json()
  assert.deepEqual(Object.keys(backup.sources), ['conexoes', 'petrobras'])
  assert.deepEqual(backup.sources.conexoes.records, ['antigo conexoes'])
  assert.equal(backup.sources.conexoes.syncedAt, oldTime)
  assert.equal(backup.sources.petrobras.syncedAt, newTime)
  failConnections = false
  const updated = await (await api('sources/petrobras/sync', { method: 'POST' })).json()
  assert.deepEqual(updated.failedSources, [])
  assert.deepEqual(updated.items.map(item => item.title), ['Nova chamada petrobras', 'Nova chamada conexoes'])
})
