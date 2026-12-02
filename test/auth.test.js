import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createAuth } from '../server/auth.js'
import { startServer } from '../server/index.js'
import { createStore } from '../server/store.js'

test('contas, convites, aprovação, recuperação de senha e preferências de fontes', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'radar-auth-'))
  const auth = await createAuth(directory)
  const adminEmail = 'admin@example.test'
  const adminPassword = 'Admin-Teste-5821-Conta'
  await auth.createAdmin(adminEmail, 'Administrador de teste', adminPassword)
  let detailLoads = 0
  const item = { id: 'chamada/1', code: '01', title: 'Chamada de teste', objective: '', statusLabel: 'Aberta', deadline: '',
    submissionsOpen: true, url: 'https://example.test/chamada/1' }
  const collectors = ['primeira', 'segunda'].map(id => ({ id, name: id, url: 'https://example.test/' + id,
    async collect() { return { items: id === 'segunda' ? [item] : [], records: [] } },
    ...(id === 'segunda' && { async loadDetails({ item }) {
      detailLoads++
      return { objective: item.title }
    } }),
  }))
  const messages = []
  const server = await startServer({ auth, store: createStore({ directory, collectors }), sendReset: async reset => { messages.push(reset) }, host: '127.0.0.1', port: 0 })
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await rm(directory, { recursive: true, force: true })
  })
  if (!server.listening) await once(server, 'listening')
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
  await auth.setSources(user.id, ['retirada'])
  assert.deepEqual((await (await request('session', researcher)).json()).user.sourceIds, [])
  assert.equal((await request('sync?summary=1', researcher, 'POST')).status, 400)
  await auth.setSources(user.id, ['retirada', 'primeira'])
  assert.deepEqual((await (await request('session', researcher)).json()).user.sourceIds, ['primeira'])
  assert.equal((await request('profile/sources', admin, 'PUT', { sourceIds: ['segunda'] })).status, 200)
  assert.deepEqual((await (await request('sources', researcher)).json()).map(source => source.id), ['primeira'])
  assert.equal((await request('sources/segunda', researcher)).status, 403)
  assert.equal((await request('sync?summary=1', researcher, 'POST')).status, 200)
  assert.equal((await request('sources/segunda?explore=1')).status, 401)
  assert.deepEqual((await (await request('sources?all=1', researcher)).json()).map(source => source.id), ['primeira', 'segunda'])
  assert.equal((await request('sources/segunda?explore=1', researcher)).status, 200)
  assert.equal((await request('sources/segunda/sync?explore=1', researcher, 'POST')).status, 200)
  assert.deepEqual((await (await request('sources', researcher)).json()).map(source => source.id), ['primeira'])
  const researcherCatalog = await (await request('opportunities', researcher)).json()
  assert.deepEqual(researcherCatalog.sources.map(source => source.id), ['primeira'])
  assert.deepEqual(researcherCatalog.items, [])
  const adminCatalog = await (await request('opportunities', admin)).json()
  assert.equal(adminCatalog.sources[0].canLoadDetails, true)
  assert.deepEqual(adminCatalog.items, [{ ...item, sourceId: 'segunda' }])
  const detailsPath = 'sources/segunda/details?item=chamada%2F1'
  assert.equal((await request(detailsPath + '&explore=1')).status, 401)
  assert.equal((await request(detailsPath, researcher)).status, 403)
  assert.equal((await request('sources/segunda/details?item=desconhecido&explore=1', researcher)).status, 404)
  const replies = await Promise.all([request(detailsPath + '&explore=1', researcher), request(detailsPath, admin)])
  for (const reply of replies) assert.deepEqual(await reply.json(), { details: { objective: item.title } })
  assert.equal(detailLoads, 1)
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

  const registration = { email: 'cadastro@example.test', name: 'Cadastro pendente', password: 'Senha-teste-cadastro-2026' }
  assert.equal((await request('registration', null, 'POST', registration)).status, 202)
  assert.equal((await request('session', null, 'POST', { login: registration.email, password: registration.password })).status, 403)
  const { users } = await (await request('admin/users', admin)).json()
  const applicant = users.find(account => account.login === registration.email)
  assert.equal(applicant.pending, true)
  assert.equal((await request('admin/users/' + applicant.id, admin, 'PATCH', { action: 'promote' })).status, 400)
  assert.equal((await request('admin/users/' + applicant.id, admin, 'PATCH', { action: 'approve' })).status, 200)
  const applicantSession = await login(registration.email, registration.password)
  assert.equal((await request('sources/segunda/sync?explore=1', applicantSession, 'POST')).status, 200)
  assert.deepEqual(await (await request('sources', applicantSession)).json(), [])

  const invite = { name: 'Convidado', email: 'convite@example.test' }
  assert.equal((await request('admin/invitations', applicantSession, 'POST', invite)).status, 403)
  const invited = await request('admin/invitations', admin, 'POST', invite)
  assert.equal(invited.status, 202)
  const confirmation = await invited.json()
  assert.equal(confirmation.token, undefined)
  assert.ok(confirmation.expiresAt > Date.now() + 71 * 3600 * 1000)
  assert.equal(messages.at(-1).kind, 'invitation')
  assert.equal(messages.at(-1).email, invite.email)
  const invitation = { token: messages.at(-1).token, password: 'Senha-teste-convite-2026' }
  assert.equal((await request('invitations/accept', null, 'POST', invitation)).status, 200)
  assert.equal((await request('invitations/accept', null, 'POST', invitation)).status, 400)
  const invitedSession = await login(invite.email, invitation.password)
  const profile = await request('profile', invitedSession, 'PUT', { name: 'Nome atualizado' })
  assert.equal((await profile.json()).user.name, 'Nome atualizado')
  const emailChange = { email: 'novo@example.test', password: invitation.password }
  assert.equal((await request('profile/email', invitedSession, 'PUT', emailChange)).status, 202)
  assert.equal(messages.at(-1).kind, 'email')
  assert.equal(messages.at(-1).email, emailChange.email)
  const verify = { token: messages.at(-1).token }
  assert.equal((await request('profile/email/confirm', null, 'POST', verify)).status, 200)
  assert.equal((await request('profile/email/confirm', null, 'POST', verify)).status, 400)
  assert.equal((await request('sources', invitedSession)).status, 401)
  assert.ok(await login(emailChange.email, invitation.password))
})
