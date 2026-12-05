import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { googleMailTransport } from '../server/google-mail.js'
import { createMailer } from '../server/mail.js'

const url = 'https://script.google.com/macros/s/test-deployment/exec'
const answer = 'https://script.googleusercontent.com/macros/echo?test=1'
const key = 'a'.repeat(64)
const to = 'pesquisador@example.test'

test('o Apps Script entrega a resposta em uma segunda requisição sem a chave de envio', async t => {
  const requests = t.mock.method(globalThis, 'fetch', async (target, options) => {
    if (target === url) return new Response(null, { status: 302, headers: { Location: answer } })
    assert.equal(String(target), answer)
    assert.equal(options.body, undefined)
    return Response.json({ ok: true })
  })
  const send = createMailer({
    RADAR_GOOGLE_MAIL_URL: url, RADAR_GOOGLE_MAIL_KEY: key, RADAR_BASE_URL: 'https://radar.example.test',
  })
  await send({ email: to, token: 'link-de-teste' })
  const [, options] = requests.mock.calls[0].arguments
  const body = JSON.parse(options.body)
  assert.equal(options.method, 'POST')
  assert.equal(options.redirect, 'manual')
  assert.equal(body.key, key)
  assert.equal(body.to, to)
  assert.match(body.text, /https:\/\/radar\.example\.test\/#redefinir=link-de-teste/)
  await send({ kind: 'notification', email: to, subject: 'Novidades', text: 'Texto', html: '<b>Texto</b>' })
  assert.equal(JSON.parse(requests.mock.calls[2].arguments[1].body).html, '<b>Texto</b>')
})

test('o cliente diferencia recusa, cota, entrega incerta e redirecionamento inesperado', async t => {
  const transport = googleMailTransport(url, key)
  const send = () => transport.sendMail({ to, subject: 'Teste', text: 'Texto' })
  let response = { ok: false, error: 'quota' }
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(response))
  await assert.rejects(send, { responseCode: 452 })
  response = { ok: false, error: 'denied' }
  await assert.rejects(send, { responseCode: 550 })
  response = { ok: false, error: 'uncertain' }
  await assert.rejects(send, error => error.responseCode === undefined)
  fetch.mock.mockImplementation(async () => new Response(null, {
    status: 302, headers: { Location: 'https://unexpected.example.test/' },
  }))
  await assert.rejects(send, /destino inesperado/)
  assert.equal(fetch.mock.callCount(), 4)
})

test('o web app só usa MailApp com a chave correta, um destinatário e cota disponível', async () => {
  const script = await readFile(new URL('../scripts/radar-gmail.gs', import.meta.url), 'utf8')
  const sent = []
  let quota = 1
  const sandbox = {
    MailApp: { getRemainingDailyQuota: () => quota, sendEmail: message => sent.push(message) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: value => ({ setMimeType: () => value }) },
  }
  runInNewContext(script.replace('__RADAR_GOOGLE_MAIL_KEY__', key), sandbox)
  const post = message => JSON.parse(sandbox.doPost({ postData: { contents: JSON.stringify(message) } }))
  const message = { key, to, subject: 'Novidades', text: 'Texto', html: '<b>Texto</b>' }
  assert.equal(post({ ...message, key: 'b'.repeat(64) }).error, 'denied')
  assert.equal(post({ ...message, to: to + ', outro@example.test' }).error, 'invalid')
  assert.equal(sent.length, 0)
  assert.equal(post(message).ok, true)
  assert.equal(sent[0].htmlBody, message.html)
  quota = 0
  assert.equal(post(message).error, 'quota')
  assert.equal(sent.length, 1)
})
