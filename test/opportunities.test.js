import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { load } from 'cheerio'
import { acceptsProposal, displayDeadline } from '../server/opportunities.js'
import { LIST_URL, normalizeOpportunities, petrobras } from '../server/sources/petrobras.js'
import { createStore } from '../server/store.js'
import { readFinepDetails } from '../server/sources/finep.js'

const row = {
  id: 123,
  numberOP: 456,
  titleOP: 'Aplicação em águas profundas',
  objective: 'Tecnologia para inspeção submarina',
  status: 'A',
  deadlineSubmissionOfProposal: '2026-12-04T02:59:59.000+00:00',
  nodeBackend: false,
}

test('classifica a disponibilidade pelo status e pelo prazo publicado', () => {
  const [item] = normalizeOpportunities([row])
  assert.equal(displayDeadline(item.deadline), '03/12/2026')
  assert.equal(acceptsProposal(item, new Date('2026-12-04T02:00:00Z')), true)
  assert.equal(acceptsProposal(item, new Date('2026-12-04T03:00:00Z')), false)
  assert.equal(acceptsProposal({ ...item, submissionsOpen: false }, new Date('2026-12-01T14:00:00Z')), false)
  assert.equal(acceptsProposal({ ...item, deadline: '03/12/2026' }, new Date('2026-12-04T02:59:59Z')), true)
  assert.equal(acceptsProposal({ ...item, deadline: '03/12/2026' }, new Date('2026-12-04T03:00:00Z')), false)
  assert.equal(acceptsProposal({ ...item, deadline: '' }, new Date()), true)
})

test('mantém links distintos para os dois sistemas de origem', () => {
  const items = normalizeOpportunities([row, row, { ...row, nodeBackend: true }])
  assert.equal(items.length, 2)
  assert.match(items[0].url, /\/opportunity\/123$/)
  assert.match(items[1].url, /\/opportunitysigitec\/123$/)
  assert.throws(() => normalizeOpportunities([{ ...row, titleOP: null }]))
})

test('a leitura é local e uma atualização inválida preserva a cópia anterior', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'radar-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  let calls = 0
  let content = [row]
  const store = createStore({
    directory,
    collectors: [petrobras],
    now: () => new Date('2026-12-01T14:00:00Z'),
    fetchList: async url => {
      assert.equal(url, LIST_URL)
      calls += 1
      return Response.json(content)
    },
  })
  assert.equal(await store.read(), null)
  assert.equal(calls, 0)
  const [first, second] = await Promise.all([store.sync(), store.sync()])
  assert.equal(first, second)
  assert.equal(calls, 1)
  assert.deepEqual(await createStore({ directory }).read(), first.snapshot)
  content = []
  assert.match((await store.sync()).failures[0].message, /lista vazia/)
  assert.deepEqual(await store.read(), first.snapshot)
  content = [{ ...row, status: 'F' }]
  assert.equal((await store.sync()).snapshot.sources.petrobras.items[0].statusLabel, 'Finalizada')
  assert.equal((await store.read()).sources.petrobras.items[0].submissionsOpen, false)
})

test('abre o backup anterior da Petrobras sem baixar dados nem reescrever o arquivo', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'radar-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const store = createStore({ directory, fetchList: () => assert.fail('A leitura deve ser local') })
  const [{ submissionsOpen, ...item }] = normalizeOpportunities([row])
  const backup = JSON.stringify({
    version: 1, source: petrobras.url, syncedAt: '2026-12-01T14:00:00.000Z',
    items: [{ ...item, id: '123', status: 'A' }], records: [row],
  })
  await writeFile(store.file, backup)
  const snapshot = await store.read()
  assert.equal(snapshot.version, 2)
  assert.deepEqual(snapshot.sources.petrobras.records, [row])
  assert.equal(snapshot.sources.petrobras.items[0].submissionsOpen, submissionsOpen)
  assert.equal(store.catalog(snapshot).items[0].sourceId, 'petrobras')
  assert.equal(await readFile(store.file, 'utf8'), backup)
})

test('uma fonte pode atualizar enquanto a cópia da outra é preservada', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'radar-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const [item] = normalizeOpportunities([row])
  let fails = false
  let title = 'Segunda fonte'
  const collectors = [
    { ...petrobras, async collect() {
      if (fails) throw new Error('Indisponível')
      return { items: [item], records: [row] }
    } },
    { id: 'outra', name: 'Outra fonte', url: 'https://example.org', async collect() {
      return { items: [{ ...item, title }], records: [title] }
    } },
  ]
  let date = new Date('2026-12-01T14:00:00Z')
  const store = createStore({ directory, collectors, now: () => date })
  assert.deepEqual(store.catalog(null).sources.map(source => source.id), ['petrobras', 'outra'])
  const first = await store.sync()
  assert.equal(first.updated, 2)
  fails = true
  title = 'Título atualizado'
  date = new Date('2026-12-02T14:00:00Z')
  const result = await store.sync()
  assert.equal(result.updated, 1)
  assert.deepEqual(result.failures.map(source => source.id), ['petrobras'])
  assert.deepEqual(result.snapshot.sources.petrobras, first.snapshot.sources.petrobras)
  const catalog = store.catalog(await store.read())
  assert.equal(catalog.syncedAt, date.toISOString())
  assert.deepEqual(catalog.items.map(({ id, sourceId }) => [id, sourceId]), [[item.id, 'petrobras'], [item.id, 'outra']])
  assert.equal(catalog.items[1].title, title)
})

test('instâncias independentes gravam fontes diferentes sem perder dados', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'radar-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const [item] = normalizeOpportunities([row])
  const stores = ['primeira', 'segunda'].map(id => createStore({
    directory,
    collectors: [{ id, name: id, url: 'https://example.org', collect: async () => ({ items: [item], records: [row] }) }],
  }))
  await Promise.all(stores.map(store => store.sync()))
  const snapshot = await stores[0].read()
  assert.deepEqual(Object.keys(snapshot.sources).sort(), ['primeira', 'segunda'])
})

test('extrai o conteúdo e os documentos públicos da chamada Finep para o modal', () => {
  const $ = load(`
    <main id="main-content"><div class="row"><h2 class="header-interna">Chamada</h2>
      <div class="component-html"><p>Descrição publicada.</p><p>Recursos previstos.</p></div>
      <ul><li><span>Contrapartida:</span><span class="dado-map">Financeira</span></li>
          <li><span>Temas:</span><span class="dado-map tema-id">123</span></li></ul>
    </div><div id="documentos-chamada-wrapper"><a href="/edital.pdf">Edital</a>
    <a href="javascript:void(0)">Sem destino</a></div></main>
  `)
  assert.deepEqual(readFinepDetails({ $, url: 'https://example.test/chamada' }), {
    objective: 'Descrição publicada.\n\nRecursos previstos.',
    fields: { Contrapartida: 'Financeira' },
    links: [{ url: 'https://example.test/edital.pdf', label: 'Edital' }],
  })
})
