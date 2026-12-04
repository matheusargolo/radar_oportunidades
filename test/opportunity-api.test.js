import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createAuth } from '../server/auth.js'
import { startServer } from '../server/index.js'
import { createStore } from '../server/store.js'

test('a API de leitura busca no perfil, pagina e aceita somente tokens ativos', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'radar-integration-'))
  const item = (id, title, deadline, url = 'https://example.test/' + id) => ({
    id, title, deadline, url, code: id, objective: 'Financiamento de pesquisa', statusLabel: 'Aberta', submissionsOpen: true,
    details: { Público: 'ICTs' }, links: [{ label: 'Edital', url: url + '.pdf' }],
  })
  const collectors = [
    { id: 'finep', name: 'Finep', url: 'https://example.test/finep', async collect() {
      return { items: [
        item('solar-1', 'Energia solar', '2099-02-03T01:00:00Z'),
        item('solar-2', 'Energia solar em redes', '2099-02-04'),
        item('bolsa', 'Bolsa de energia solar', ''),
        item('encerrada', 'Energia solar', '2000-01-01'),
      ], records: [] }
    } },
    { id: 'cnpq', name: 'CNPq', url: 'https://example.test/cnpq', async collect() {
      return { items: [item('cnpq-01', 'Energia solar no CNPq', '')], records: [] }
    } },
  ]
  const auth = await createAuth(directory, null)
  const store = createStore({ directory, collectors, storage: null })
  const adminCredentials = await auth.createAdmin('admin-api@example.test', 'Admin', 'Senha-Teste-API-601')
  const credentials = await auth.createResearcher('api@example.test', 'Integração')
  const admin = await auth.login(adminCredentials.login, adminCredentials.password)
  const session = await auth.login(credentials.login, credentials.password)
  await auth.setSources(session.user.id, ['finep'])
  await store.sync()
  const server = await startServer({ auth, store, sendReset: async () => {}, port: 0 })
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await rm(directory, { recursive: true, force: true })
  })
  if (!server.listening) await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port + '/api/'
  const request = (path, headers, method = 'GET') => fetch(base + path, { method, headers })
  const cookie = { Cookie: 'radar_session=' + session.token }
  const issued = () => request('profile/api-token', cookie, 'PUT')
  const bearer = token => ({ Authorization: 'Bearer ' + token })
  const error = async (response, status, code) => {
    assert.equal(response.status, status)
    assert.equal((await response.json()).code, code)
  }

  await error(await request('v1/opportunities', cookie), 401, 'invalid_token')
  assert.equal((await request('profile/api-token', {}, 'PUT')).status, 401)
  assert.deepEqual(await (await request('profile/api-token', cookie)).json(), { expiresAt: null })
  const { token, expiresAt } = await (await issued()).json()
  assert.match(token, /^[a-f0-9]{64}$/)
  assert.ok(Date.parse(expiresAt) > Date.now())
  const headers = bearer(token)
  assert.equal((await request('profile/api-token', headers, 'PUT')).status, 401)
  assert.equal((await request('sources', headers)).status, 401)
  await error(await request('v1/opportunities', headers, 'POST'), 405, 'method_not_allowed')
  await error(await request('v1/opportunities?source=cnpq', headers), 403, 'source_not_allowed')
  await error(await request('v1/opportunities?source=missing', headers), 400, 'invalid_source')
  await error(await request('v1/opportunities?q=%22solar', headers), 400, 'invalid_query')
  for (const query of ['limit=101', 'deadlineFrom=2099-02-30', 'q=one&q=two', 'page=0']) {
    await error(await request('v1/opportunities?' + query, headers), 400, 'invalid_parameters')
  }
  assert.deepEqual((await (await request('v1/sources', headers)).json()).sources.map(source => source.id), ['finep'])
  const query = 'q=' + encodeURIComponent('"energia solar" -bolsa')
  const first = await (await request('v1/opportunities?' + query + '&limit=1', headers)).json()
  assert.equal(first.total, 2)
  assert.equal(first.nextPage, 2)
  assert.equal(first.items[0].id, 'solar-1')
  assert.equal(first.items[0].deadlineDay, '2099-02-02')
  assert.equal(first.items[0].details.Público, 'ICTs')
  assert.equal(first.items[0].links[0].label, 'Edital')
  const next = await (await request('v1/opportunities?' + query + '&limit=1&page=2', headers)).json()
  assert.equal(next.nextPage, null)
  assert.equal(next.items[0].id, 'solar-2')
  const dated = await (await request('v1/opportunities?deadlineFrom=2099-02-02&deadlineTo=2099-02-02', headers)).json()
  assert.deepEqual(dated.items.map(item => item.id), ['solar-1'])
  const closed = await (await request('v1/opportunities?availability=closed', headers)).json()
  assert.deepEqual(closed.items.map(item => [item.id, item.open]), [['encerrada', false]])
  await auth.setSources(session.user.id, ['cnpq'])
  const updated = await (await request('v1/opportunities', headers)).json()
  assert.deepEqual(updated.items.map(item => item.sourceId), ['cnpq'])

  const newToken = (await (await issued()).json()).token
  await error(await request('v1/opportunities', headers), 401, 'invalid_token')
  assert.equal((await request('v1/opportunities', bearer(newToken))).status, 200)
  assert.equal((await request('profile/api-token', cookie, 'DELETE')).status, 204)
  await error(await request('v1/opportunities', bearer(newToken)), 401, 'invalid_token')
  const suspendedToken = (await (await issued()).json()).token
  assert.equal(await auth.changeAccess(admin.user.id, session.user.id, 'disable'), true)
  assert.equal(await auth.changeAccess(admin.user.id, session.user.id, 'enable'), true)
  await error(await request('v1/opportunities', bearer(suspendedToken)), 401, 'invalid_token')
})
