import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { load } from 'cheerio'
import { alertMessage } from '../server/alert-message.js'
import { alertSources, deliverAlerts, evaluateAlerts, nightAt, runNightly } from '../server/alerts.js'
import { createAuth } from '../server/auth.js'
import { startServer } from '../server/index.js'
import { createMailer } from '../server/mail.js'
import { createStore } from '../server/store.js'

const password = 'Senha-temporária-de-teste'
const quiet = { error() {} }
const item = id => ({ id, code: '', title: 'Inovação ' + id, objective: '', statusLabel: 'Aberta', deadline: '',
  submissionsOpen: true, url: 'https://example.test/' + id })

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'radar-alerts-'))
  let auth = await createAuth(directory, null)
  let server
  t.after(async () => {
    if (server) await new Promise(resolve => server.close(resolve))
    else auth.close()
    await rm(directory, { recursive: true, force: true })
  })
  const time = { now: new Date('2026-12-02T00:10:00Z') }
  const values = { primeira: [item('um'), item('dois')], segunda: [item('tres')] }
  const collectors = Object.keys(values).map(id => ({ id, name: id, url: 'https://example.test',
    collect: () => {
      if (values[id] === null) throw new Error('Portal indisponível')
      return { items: values[id], records: [] }
    },
  }))
  const store = createStore({ directory, collectors, now: () => time.now, storage: null })
  const create = async (name, admin = false) => {
    const account = admin ? await auth.createAdmin(name + '@example.test', name, password)
      : await auth.createResearcher(name + '@example.test', name)
    assert.ok(!account.error)
    const { user } = await auth.login(account.login, account.password)
    await auth.setSources(user.id, Object.keys(values))
    return { id: user.id, password: account.password }
  }
  const { id: first } = await create('matheus', true)
  return { get auth() { return auth }, store, first, time, values, create,
    serve: async () => { server = await startServer({ auth, store, sendReset: null, port: 0 }); return server },
    restart: async () => { auth.close(); auth = await createAuth(directory, null) },
  }
}

test('envia o primeiro conjunto via SMTP e guarda o histórico quando fontes falham ou resultados reaparecem', async t => {
  const f = await fixture(t)
  const messages = []
  // SMTP capture on loopback exercises the same transport as production.
  const smtp = createServer(socket => {
    let data = ''
    let reading = false
    let buffered = ''
    socket.setEncoding('utf8')
    socket.write('220 localhost SMTP\r\n')
    socket.on('data', chunk => {
      buffered += chunk
      const lines = buffered.split('\r\n')
      buffered = lines.pop()
      for (const line of lines) {
        if (reading && line !== '.') {
          data += line + '\n'
        } else if (reading) {
          messages.push(data)
          reading = false
          socket.write('250 Accepted\r\n')
        } else if (line === 'DATA') {
          reading = true
          socket.write('354 End with dot\r\n')
        } else if (line === 'QUIT') {
          socket.end('221 Bye\r\n')
        } else {
          socket.write('250 OK\r\n')
        }
      }
    })
  }).listen(0, '127.0.0.1')
  t.after(() => smtp.close())
  await once(smtp, 'listening')
  const send = createMailer({ RADAR_SMTP_HOST: '127.0.0.1', RADAR_SMTP_PORT: String(smtp.address().port) })
  const { id } = await f.auth.alerts.add(f.first, { query: '(inovação OU pesquisa) -bolsa' }, saved => alertSources(f.store, saved))
  async function run(date) {
    f.time.now = new Date(date)
    const { day, start, active } = nightAt(f.time.now)
    assert.equal(active, true)
    const { failures } = await f.store.sync()
    const settings = { alerts: f.auth.alerts, day, send, log: quiet }
    const result = await evaluateAlerts({ ...settings, store: f.store, since: start, now: f.time.now, baseUrl: 'https://radar.example.test' })
    await Promise.all([deliverAlerts(settings), deliverAlerts(settings)])
    return { ...result, failures: failures.length }
  }
  assert.deepEqual(await run('2026-12-02T00:10:00Z'), { matches: 3, failed: 0, failures: 0 })
  assert.equal(messages.length, 1)
  const health = await f.auth.alerts.health('2026-12-01', true, true)
  assert.equal(health.email, 'accepted')
  assert.deepEqual(health.events.map(event => event.event), ['mail-accepted'])
  assert.match(messages[0], /To: matheus@example\.test/)
  assert.match(messages[0], /Content-Type: multipart\/alternative/)
  assert.match(messages[0], /Content-Type: text\/plain/)
  assert.match(messages[0], /Content-Type: text\/html/)
  assert.match(messages[0], /3 novas oportunidades/)
  assert.match(messages[0], /https:\/\/example\.test\/tres/)
  await f.restart()
  assert.deepEqual(await f.auth.alerts.list(f.first), [{ id, query: '(inovação OU pesquisa) -bolsa', sourceId: '', openOnly: true }])
  assert.equal((await run('2026-12-02T00:20:00Z')).matches, 0)
  f.values.primeira = []
  f.values.segunda = null
  assert.deepEqual(await run('2026-12-03T00:10:00Z'), { matches: 0, failed: 0, failures: 1 })
  f.values.primeira = [item('um'), item('quatro')]
  f.values.segunda = [item('tres')]
  assert.equal((await run('2026-12-04T00:10:00Z')).matches, 1)
  assert.equal(messages.length, 2)
  assert.match(messages[1], /https:\/\/example\.test\/quatro/)
  assert.doesNotMatch(messages[1], /https:\/\/example\.test\/(um|tres)/)
  assert.deepEqual(nightAt(new Date('2026-12-04T00:12:15.100Z')), {
    active: true, day: '2026-12-03', start: '2026-12-04T00:00:00.000Z',
  })
  assert.deepEqual(nightAt(new Date('2026-12-04T01:00:00Z')), {
    active: true, day: '2026-12-03', start: '2026-12-04T00:00:00.000Z',
  })
  assert.equal(nightAt(new Date('2026-12-04T02:00:00Z')).active, false)
})

test('mantém aviso pendente de uma noite até a próxima entrega e registra o lote', async t => {
  const f = await fixture(t)
  const { id } = await f.auth.alerts.add(f.first, { query: 'inovação' }, saved => alertSources(f.store, saved))
  await f.store.sync()
  const firstNight = nightAt(f.time.now)
  const options = { store: f.store, alerts: f.auth.alerts, alertId: id, now: f.time.now,
    since: firstNight.start, day: firstNight.day, baseUrl: 'https://radar.example.test', log: quiet }
  assert.equal((await evaluateAlerts(options)).matches, 3)
  await f.restart()
  assert.equal((await f.auth.alerts.due('2026-12-02', id)).length, 0)
  const payloads = []
  const delivered = await deliverAlerts({
    alerts: f.auth.alerts, day: '2026-12-02', send: async message => payloads.push(message),
    refresh: async mail => {
      const keys = JSON.parse(mail.opportunity_keys)
      return { keys, message: {} }
    },
  })
  assert.equal(delivered, 1)
  const batch = payloads[0].text.match(/lote=([\w-]+)/)[1]
  assert.equal((await f.auth.alerts.batch(f.first, batch)).state, 'mail-accepted')
  assert.equal(await f.auth.alerts.batch(f.first + 1, batch), undefined)
  assert.deepEqual(await f.auth.alerts.pending('2026-12-02', Date.now()), [])
})

test('um alerta enviado com chave antiga reconhece a oportunidade republicada', async t => {
  const f = await fixture(t)
  const url = 'https://example.test/editais/42'
  f.values.primeira = [{ ...item('antigo'), url }]
  f.values.segunda = []
  await f.store.sync()
  const { id } = await f.auth.alerts.add(f.first, { query: 'inovação' }, saved => alertSources(f.store, saved))
  const day = '2026-12-01'
  const [alert] = await f.auth.alerts.due(day, id)
  const legacy = new Map([[JSON.stringify(['primeira', 'antigo']), { source: { id: 'primeira' } }]])
  await f.auth.alerts.stage(alert, day, new Set(['primeira', 'segunda']), legacy, () => ({ text: 'Teste', html: null }))
  assert.equal(await deliverAlerts({ alerts: f.auth.alerts, day, send: async () => {} }), 1)

  f.time.now = new Date('2026-12-03T00:10:00Z')
  f.values.primeira = []
  f.values.segunda = [{ ...item('republicacao'), url }]
  await f.store.sync()
  const next = nightAt(f.time.now)
  const results = await evaluateAlerts({ store: f.store, alerts: f.auth.alerts, day: next.day, since: next.start,
    now: f.time.now, baseUrl: 'https://radar.example.test', log: quiet })
  assert.deepEqual(results, { matches: 0, failed: 0 })
})

test('a API limita buscas, valida filtros e impede que outra conta remova um alerta', async t => {
  const f = await fixture(t)
  const otherAccount = await f.create('outra')
  const server = await f.serve()
  if (!server.listening) await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}/api/`
  const request = (path, method = 'GET', cookie = '', body) => fetch(base + path, {
    method, headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  async function login(name, accountPassword = password) {
    const response = await request('session', 'POST', '', { login: name + '@example.test', password: accountPassword })
    assert.equal(response.status, 200)
    return response.headers.get('Set-Cookie').split(';')[0]
  }
  const matheus = await login('matheus')
  const other = await login('outra', otherAccount.password)
  assert.equal((await request('alerts')).status, 401)
  assert.equal((await request('source-follows')).status, 401)
  await f.auth.setSources(f.first, ['primeira'])
  assert.equal((await request('source-follows/fora', 'PUT', matheus)).status, 404)
  assert.equal((await request('source-follows/segunda', 'PUT', matheus)).status, 200)
  assert.equal((await request('source-follows/segunda', 'PUT', matheus)).status, 200)
  assert.deepEqual(await (await request('source-follows', 'GET', matheus)).json(), { sourceIds: ['segunda'] })
  await request('source-follows/segunda', 'DELETE', other)
  assert.deepEqual(await (await request('source-follows', 'GET', matheus)).json(), { sourceIds: ['segunda'] })
  await request('source-follows/segunda', 'DELETE', matheus)
  assert.deepEqual(await (await request('source-follows', 'GET', matheus)).json(), { sourceIds: [] })
  assert.equal((await request('admin/nightly', 'GET', other)).status, 403)
  assert.deepEqual((await (await request('admin/nightly?day=2026-12-01', 'GET', matheus)).json()).events, [])
  assert.equal((await request('alerts', 'POST', matheus, { query: 'energia OU' })).status, 400)
  assert.equal((await request('alerts', 'POST', matheus, { query: 'energia', sourceId: 'fora' })).status, 400)
  const responses = await Promise.all(Array.from({ length: 11 }, (_, id) => request('alerts', 'POST', matheus, { query: 'energia ' + id })))
  assert.equal(responses.filter(response => response.status === 200).length, 10)
  assert.equal(responses.filter(response => response.status === 409).length, 1)
  const { alerts, emailEnabled } = await (await request('alerts', 'GET', matheus)).json()
  assert.equal(emailEnabled, false)
  assert.equal((await request('alerts', 'POST', matheus, { query: alerts[0].query })).status, 200)
  await request('alerts/' + alerts[0].id, 'DELETE', other)
  assert.deepEqual((await (await request('alerts', 'GET', matheus)).json()).alerts, alerts)
  assert.deepEqual((await (await request('alerts', 'GET', other)).json()).alerts, [])
  await request('alerts/' + alerts[0].id, 'DELETE', matheus)
  assert.equal((await (await request('alerts', 'GET', matheus)).json()).alerts.length, 9)
})

test('uma fonte sem referência anterior ganha uma base na recuperação e só avisa inclusões posteriores', async t => {
  const f = await fixture(t)
  const alerts = f.auth.alerts
  await alerts.add(f.first, { query: 'inovação' }, saved => alertSources(f.store, saved))
  const deliveries = []
  const send = async mail => { deliveries.push(mail.text) }
  async function run(timestamp) {
    f.time.now = new Date(timestamp)
    const { day, start } = nightAt(f.time.now)
    await f.store.sync()
    const options = { alerts, day, send, log: quiet }
    await evaluateAlerts({ ...options, store: f.store, since: start, now: f.time.now, baseUrl: 'https://radar.example.test' })
    return deliverAlerts(options)
  }
  f.values.segunda = null
  assert.equal(await run('2026-12-02T00:10:00Z'), 1)
  f.values.segunda = [item('tres')]
  assert.equal(await run('2026-12-03T00:10:00Z'), 0)
  f.values.segunda.push(item('quatro'))
  assert.equal(await run('2026-12-04T00:10:00Z'), 1)
  assert.match(deliveries[1], /https:\/\/example\.test\/quatro/)
  assert.doesNotMatch(deliveries[1], /https:\/\/example\.test\/tres/)
})

test('seguir fontes avisa inclusões sem filtro e deduplica buscas, coletas e republicações', async t => {
  const f = await fixture(t)
  const original = f.values.primeira[0]
  const url = 'https://example.test/editais/42'
  const newItem = { ...item('aviso'), title: 'Inovação em dados', url, submissionsOpen: false, statusLabel: 'Encerrada' }
  const sent = []
  await f.store.sync('primeira')
  await f.auth.setSources(f.first, ['primeira'])
  await f.auth.alerts.follow(f.first, 'primeira', ['primeira'], f.time.now.getTime())
  await f.auth.alerts.follow(f.first, 'segunda', [], f.time.now.getTime())
  await f.auth.alerts.add(f.first, { query: 'inovação', openOnly: false }, saved => alertSources(f.store, saved))

  async function run(timestamp) {
    f.time.now = new Date(timestamp)
    const { day, start } = nightAt(f.time.now)
    await f.store.sync()
    const settings = { alerts: f.auth.alerts, day, send: async mail => sent.push(mail), log: quiet }
    await evaluateAlerts({ ...settings, store: f.store, since: start, now: f.time.now, baseUrl: 'https://radar.example.test' })
    return deliverAlerts(settings)
  }

  f.values.primeira = [original, newItem]
  assert.equal(await run('2026-12-03T00:10:00Z'), 2)
  const followMail = sent.find(mail => mail.subject === 'Radar: novidades de fonte seguida')
  const searchMail = sent.find(mail => mail.subject === 'Radar: alerta de busca')
  assert.match(followMail.text, /Fonte seguida: primeira/)
  assert.match(followMail.text, /Inovação em dados/)
  assert.doesNotMatch(followMail.text, /Inovação (um|tres)/)
  assert.match(searchMail.text, /Alerta de busca: inovação/)
  assert.match(searchMail.text, /Inovação um/)
  assert.doesNotMatch(searchMail.text, /Inovação em dados/)
  await f.restart()
  assert.deepEqual(await f.auth.alerts.follows(f.first), ['primeira', 'segunda'])
  await f.auth.alerts.unfollow(f.first, 'primeira')
  f.values.primeira = []
  f.values.segunda = [f.values.segunda[0], { ...newItem, id: 'republicada' }, item('quatro')]
  assert.equal(await run('2026-12-04T00:10:00Z'), 1)
  assert.match(sent[2].text, /Fonte seguida: segunda/)
  assert.match(sent[2].text, /Inovação quatro/)
  assert.doesNotMatch(sent[2].text, /Inovação (em dados|tres)/)
  const batchId = sent[2].text.match(/lote=([\w-]+)/)[1]
  assert.equal((await f.auth.alerts.batch(f.first, batchId)).source_id, 'segunda')
  assert.equal(await run('2026-12-04T00:28:00Z'), 0)

  const server = await f.serve()
  if (!server.listening) await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}/api/`
  const session = await fetch(base + 'session', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ login: 'matheus@example.test', password }) })
  const batch = await fetch(base + 'analysis?batch=' + batchId, { headers: { Cookie: session.headers.get('Set-Cookie').split(';')[0] } })
  assert.equal(batch.status, 200)
  assert.deepEqual((await batch.json()).catalog.items.map(item => item.title), ['Inovação quatro'])
})

test('o alerta agrupa fontes, apresenta a busca e limita o resumo ao campo disponível', () => {
  const query = 'título:"energia <solar>" -bolsa'
  const results = [
    { source: { id: 'fapesp', name: 'FAPESP' }, open: true,
      item: { ...item('solar'), title: 'Energia <solar>', deadline: '2027-01-20', details: { Modalidade: 'Auxílio à Pesquisa' } } },
    { source: { id: 'finep', name: 'Finep' }, open: false,
      item: { ...item('dados'), objective: 'Pesquisa & inovação. '.repeat(15), details: { Modalidade: 'Campo alternativo' } } },
  ]
  const { html, text } = alertMessage({
    alert: { query, source_id: '', open_only: 0 }, results, day: '2026-12-02',
    baseUrl: 'https://radar.example.test', checkedNames: ['FAPESP', 'Finep'], skippedNames: ['CNPq'],
  })
  const $ = load(html)
  assert.equal($('h1').text(), '2 novas oportunidades')
  assert.match($('h2').eq(1).text(), /FAPESP\s+1 nova/)
  assert.match($('h2').eq(2).text(), /Finep\s+1 nova/)
  assert.match($('body').text(), /Fontes aguardando atualização · CNPq/)
  assert.match($('body').text(), /Modalidade · Auxílio à Pesquisa/)
  assert.match($('body').text(), /Pesquisa & inovação/)
  assert.doesNotMatch($('body').text(), /Campo alternativo/)
  assert.equal($('solar').length, 0)
  assert.match($('h3').first().text(), /Energia <solar>/)
  assert.deepEqual($('a').map((_, link) => $(link).attr('href')).get(),
    ['https://example.test/solar', 'https://example.test/dados', 'https://radar.example.test/#painel'])
  assert.ok(text.includes(query))
  assert.match(text, /Prazo até 20\/01\/2027/)
  assert.match(text, /inovação\.[^\n]*…/)
})

test('lotes grandes de uma fonte seguida cabem no relay e vinculam a lista completa', () => {
  const results = Array.from({ length: 200 }, (_, id) => ({
    source: { id: 'primeira', name: 'Primeira' }, open: true,
    item: { ...item(String(id)), url: 'https://example.test/' + 'a'.repeat(800) + id, objective: 'Dados '.repeat(60) },
  }))
  const message = alertMessage({ alert: { query: '', source_id: 'primeira' }, results, day: '2026-12-02',
    baseUrl: 'https://radar.example.test', checkedNames: ['Primeira'], skippedNames: [], batchId: 'teste' })
  assert.ok(Buffer.byteLength(JSON.stringify(message)) <= 145_000)
  assert.match(message.text, /Este e-mail lista \d+ de 200 oportunidades/)
  assert.match(message.text, /https:\/\/radar\.example\.test\/#analises\?lote=teste/)
})

test('a rodada avulsa respeita a janela de Brasília e não repete envios', async t => {
  const f = await fixture(t)
  const sent = []
  const alerts = f.auth.alerts
  await alerts.add(f.first, { query: 'Inovação' }, saved => alertSources(f.store, saved))
  const run = () => runNightly({ store: f.store, alerts, send: mail => sent.push(mail),
    baseUrl: 'https://radar.example.test', log: quiet })

  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-01T23:59:00Z') })
  await run()
  assert.equal(sent.length, 0)

  t.mock.timers.setTime(f.time.now.getTime())
  await run()
  await run()
  assert.equal(sent.length, 1)
  const health = await alerts.health('2026-12-01', true)
  assert.equal(health.lastCompletedNight, '2026-12-01')
  assert.equal(health.email, 'accepted')
})
