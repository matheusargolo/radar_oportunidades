import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from 'node:test'
import { createAuth } from '../server/auth.js'
import { startServer } from '../server/index.js'
import { createStore } from '../server/store.js'

test('Análises persiste área e triagem por conta, respeitando as fontes autorizadas', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'radar-analysis-'))
  const collector = id => ({
    id, name: id, url: 'https://example.test',
    async collect() {
      return { records: [], items: [{
        id, code: '', title: 'Inovação em ' + id, objective: '', statusLabel: 'Aberta',
        deadline: '', submissionsOpen: true, url: 'https://example.test/chamadas/' + id,
      }] }
    },
  })
  const storage = { url: pathToFileURL(join(directory, 'radar.sqlite')).href }
  const store = createStore({ directory, storage, collectors: ['fapesp', 'capes'].map(collector) })
  await store.sync()
  const auth = await createAuth(directory, null)
  const server = await startServer({ auth, store, port: 0, sendReset: null })
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await rm(directory, { recursive: true, force: true })
  })
  if (!server.listening) await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port + '/api/'
  const password = 'Conta-Radar-Analises-349'
  const first = await auth.createAdmin('primeira@example.test', 'Primeira', password)
  const second = await auth.createResearcher('segunda@example.test', 'Segunda')
  const a = await auth.login(first.login, first.password)
  const b = await auth.login(second.login, second.password)
  await auth.setSources(a.user.id, ['fapesp', 'capes'])
  await auth.setSources(b.user.id, ['fapesp'])
  const request = (identity, path, method = 'GET', body) => fetch(base + path, {
    method,
    headers: { cookie: 'radar_session=' + identity.token, ...(body && { 'content-type': 'application/json' }) },
    ...(body && { body: JSON.stringify(body) }),
  })

  assert.equal((await fetch(base + 'analysis')).status, 401)
  const initial = await (await request(a, 'analysis')).json()
  const firstItem = initial.catalog.items.find(item => item.sourceId === 'fapesp')
  const hiddenItem = initial.catalog.items.find(item => item.sourceId === 'capes')
  assert.equal((await request(a, 'analysis/area', 'PUT', { query: '(' })).status, 400)
  assert.ok((await request(a, 'analysis/area', 'PUT', { query: 'inovação' })).ok)
  const review = 'analysis/reviews/' + firstItem.id
  assert.ok((await request(a, review, 'PATCH', { effort: 'high' })).ok)
  assert.ok((await request(a, review, 'PATCH', { decision: 'prioritize' })).ok)
  const saved = await (await request(a, 'analysis?source=fapesp')).json()
  assert.equal(saved.query, 'inovação')
  assert.deepEqual(saved.reviews, { [firstItem.id]: { decision: 'prioritize', effort: 'high' } })
  assert.deepEqual(saved.catalog.items.map(item => item.id), [firstItem.id])
  const monitor = 'analysis/monitors/' + firstItem.id
  assert.ok((await request(a, monitor, 'PUT', { enabled: true })).ok)
  assert.ok((await request(a, review, 'PATCH', { note: 'Confirmar parceiro' })).ok)
  assert.deepEqual(await (await request(a, review + '?source=fapesp', 'PUT')).json(),
    { decision: 'prioritize', effort: 'high', note: 'Confirmar parceiro' })
  const tracked = await (await request(a, 'analysis?portfolio=1')).json()
  assert.deepEqual(tracked.catalog.items.map(item => item.id), [firstItem.id])
  assert.equal(tracked.reviews[firstItem.id].note, 'Confirmar parceiro')
  assert.equal(tracked.monitors[firstItem.id].status, 'open')
  await auth.setSources(a.user.id, ['capes'])
  const outOfScope = await (await request(a, 'analysis?portfolio=1')).json()
  assert.deepEqual(outOfScope.catalog.items.map(item => item.id), [firstItem.id])
  assert.equal(outOfScope.reviews[firstItem.id].note, 'Confirmar parceiro')
  await auth.setSources(a.user.id, ['fapesp', 'capes'])
  const independent = await (await request(b, 'analysis')).json()
  assert.deepEqual(independent.reviews, {})
  assert.equal(independent.query, '')
  assert.equal((await request(b, 'analysis?source=capes')).status, 403)
  assert.equal((await request(b, 'analysis/reviews/' + hiddenItem.id, 'PATCH', { effort: 'low' })).status, 404)
  assert.deepEqual(await (await request(b, 'analysis/reviews')).json(), { decisions: {} })
  const outsideReview = 'analysis/reviews/' + hiddenItem.id + '?source=capes&explore=1'
  assert.equal((await (await request(b, outsideReview, 'PUT')).json()).decision, 'watch')
  assert.deepEqual(await (await request(b, 'analysis/reviews')).json(), { decisions: { [hiddenItem.id]: 'watch' } })
  assert.deepEqual(await (await request(a, 'analysis/reviews')).json(), { decisions: { [firstItem.id]: 'prioritize' } })
  assert.deepEqual((await (await request(b, 'analysis?portfolio=1')).json()).catalog.items.map(item => item.id), [hiddenItem.id])
  assert.equal((await request(b, 'analysis?source=capes')).status, 403)
  assert.equal((await request(a, review, 'PATCH', { effort: 'inventado' })).status, 400)
  assert.ok((await request(a, review, 'DELETE')).ok)
  assert.deepEqual((await (await request(a, 'analysis')).json()).reviews, {})
})
