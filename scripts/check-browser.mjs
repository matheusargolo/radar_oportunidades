import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { chromium } from 'playwright-core'
import { createAuth } from '../server/auth.js'
import { startServer } from '../server/index.js'
import { createStore } from '../server/store.js'

const directory = await mkdtemp(join(tmpdir(), 'radar-browser-'))
let browser
let app

try {
  const original = 'Pesquisa sobre rios'
  const revised = 'Pesquisa sobre rios prorrogada'
  let title = original
  const source = {
    id: 'fapesp', name: 'FAPESP', url: 'https://example.test',
    async collect() {
      return {
        records: [],
        items: [{ id: 'one', code: '1', title, deadline: '', objective: 'Pesquisa aplicada.',
          statusLabel: 'Aberta', submissionsOpen: true, url: 'https://example.test/chamadas/1' }],
      }
    },
  }
  const store = createStore({ directory, remote: null, collectors: [source] })
  await store.sync()
  const auth = await createAuth(directory, null)
  const { login, password } = await auth.createAdmin('browser@example.test', 'Conta de teste', 'Conta-local-Radar-2026')
  const { user } = await auth.login(login, password)
  await auth.setSources(user.id, ['fapesp'])
  app = await startServer({ store, auth, port: 0, sendReset: null })
  if (!app.listening) await once(app, 'listening')
  const url = 'http://127.0.0.1:' + app.address().port
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 375, height: 820 } })
  assert.ok((await context.request.post(url + '/api/session', { data: { login, password } })).ok())
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  await page.goto(url + '/#fapesp')
  await page.getByRole('button', { name: original, exact: true }).waitFor()
  await page.waitForFunction(async () => {
    const db = await new Promise(resolve => {
      const request = indexedDB.open('radar-catalogs', 1)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
    })
    if (!db?.objectStoreNames.contains('catalogs')) return false
    const count = await new Promise(resolve => {
      const request = db.transaction('catalogs').objectStore('catalogs').count()
      request.onsuccess = () => resolve(request.result)
    })
    db.close()
    return count > 0
  })
  title = revised
  await store.sync()
  await page.reload()
  await page.getByRole('button', { name: revised, exact: true }).waitFor()

  await page.getByRole('link', { name: 'Análises' }).click()
  await page.getByRole('combobox', { name: 'Minha decisão para ' + revised }).selectOption('watch')
  await page.getByText('Triagem salva.').waitFor()
  await page.getByRole('button', { name: 'Acompanhadas', exact: true }).click()
  await page.getByLabel('Próxima ação').fill('Conferir parceiro')
  await page.getByRole('button', { name: 'Salvar próxima ação' }).click()
  await page.getByText('Triagem salva.').waitFor()
  await page.getByRole('button', { name: 'Buscar chamadas' }).click()
  await page.getByLabel('Tema ou área de pesquisa').fill('astrofísica')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await page.getByText('Nenhuma oportunidade para esses filtros.').waitFor()
  await page.getByRole('button', { name: 'Acompanhadas', exact: true }).click()
  assert.equal(await page.getByLabel('Próxima ação').inputValue(), 'Conferir parceiro')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  console.log('Navegador: cache revalidado, carteira independente, próxima ação persistente e tela de 375 px.')
} finally {
  await browser?.close()
  if (app) await new Promise(resolve => app.close(resolve))
  await rm(directory, { recursive: true, force: true })
}
