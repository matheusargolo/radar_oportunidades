import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createAuth } from '../server/auth.js'
import { startServer } from '../server/index.js'
import { createStore } from '../server/store.js'

test('contas, preferências isoladas, gestão de acesso e recuperação de senha', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'radar-auth-'))
  const auth = createAuth(directory)
  const adminEmail = 'admin@example.test'
  const adminPassword = 'Admin-Teste-5821-Conta'
  await auth.createAdmin(adminEmail, 'Administrador de teste', adminPassword)
  const collectors = ['primeira', 'segunda'].map(id => ({ id, name: id, url: 'https://example.test/' + id,
    async collect() { return { items: [], records: [] } },
  }))
  const messages = []
  const server = startServer({ auth, store: createStore({ directory, collectors }), sendReset: async reset => { messages.push(reset) }, host: '127.0.0.1', port: 0 })
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await rm(directory, { recursive: true, force: true })
  })
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port
  const request = (path, cookie, method = 'GET', body) => fetch(base + '/api/' + path, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  async function login(email, password) {
    const response = await request('session', null, 'POST', { login: email, password })
    assert.equal(response.status, 200)
    const cookie = response.headers.get('Set-Cookie')
    assert.match(cookie, /HttpOnly; SameSite=Lax/)
    return cookie.split(';')[0]
  }

  assert.equal((await request('sources')).status, 401)
  const admin = await login(adminEmail, adminPassword)
  const created = await request('admin/users', admin, 'POST', { email: 'pesquisador@example.test', name: 'Pesquisador teste' })
  assert.equal(created.status, 201)
  const { login: email, password } = await created.json()
  const researcher = await login(email, password)
  const { user } = await (await request('session', researcher)).json()
  assert.equal(user.role, 'researcher')
  assert.equal(user.sourceIds, null)
  assert.equal((await request('admin/users', researcher)).status, 403)
  assert.equal((await request('profile/sources', researcher, 'PUT', { sourceIds: ['inexistente'] })).status, 400)
  assert.equal((await request('profile/sources', researcher, 'PUT', { sourceIds: ['primeira'] })).status, 200)
  assert.equal((await request('profile/sources', admin, 'PUT', { sourceIds: ['segunda'] })).status, 200)
  assert.deepEqual((await (await request('sources', researcher)).json()).map(source => source.id), ['primeira'])
  assert.equal((await request('sources/segunda', researcher)).status, 403)
  assert.equal((await request('sync?summary=1', researcher, 'POST')).status, 200)
  const backup = await (await request('backup', researcher)).json()
  assert.deepEqual(Object.keys(backup.sources), ['primeira'])
  assert.equal((await request('admin/users/' + user.id, admin, 'PATCH', { action: 'promote' })).status, 200)
  assert.equal((await request('admin/users', researcher)).status, 200)
  assert.equal((await request('admin/users/' + user.id, admin, 'PATCH', { action: 'disable' })).status, 200)
  assert.equal((await request('sources', researcher)).status, 401)
  assert.equal((await request('session', null, 'POST', { login: email, password })).status, 401)
  assert.equal((await request('recovery', null, 'POST', { email })).status, 202)
  assert.equal(messages.length, 0)
  assert.equal((await request('admin/users/' + user.id, admin, 'PATCH', { action: 'enable' })).status, 200)
  const oldSession = await login(email, password)
  assert.equal((await request('recovery', null, 'POST', { email })).status, 202)
  assert.equal(messages.length, 1)
  const next = { token: messages[0].token, password: 'Senha-nova-teste-2026' }
  assert.equal((await request('recovery/reset', null, 'POST', next)).status, 200)
  assert.equal((await request('recovery/reset', null, 'POST', next)).status, 400)
  assert.equal((await request('sources', oldSession)).status, 401)
  assert.ok(await login(email, next.password))
})
