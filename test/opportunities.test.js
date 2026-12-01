import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { acceptsProposal, displayDeadline, LIST_URL, normalizeOpportunities } from '../server/opportunities.js'
import { createStore } from '../server/store.js'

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
  assert.equal(acceptsProposal({ ...item, status: 'CC' }, new Date('2026-12-01T14:00:00Z')), false)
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
  assert.deepEqual(await createStore({ directory }).read(), first)
  content = []
  await assert.rejects(store.sync(), /lista vazia/)
  assert.deepEqual(await store.read(), first)
  content = [{ ...row, status: 'F' }]
  assert.equal((await store.sync()).items[0].statusLabel, 'Finalizada')
  assert.equal((await store.read()).items[0].status, 'F')
})
