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
  const store = createStore({ directory, storage: null, collectors: [source] })
  await store.sync()
  const auth = await createAuth(directory, null)
  const { login, password } = await auth.createAdmin('browser@example.test', 'Conta de teste', 'Conta-local-Radar-2026')
  const { user } = await auth.login(login, password)
  await auth.setSources(user.id, ['fapesp'])
  app = await startServer({ store, auth, port: 0, sendReset: null })
  if (!app.listening) await once(app, 'listening')
  const url = 'http://127.0.0.1:' + app.address().port
  browser = await chromium.launch({ ...(process.env.RADAR_CHROME ? { executablePath: process.env.RADAR_CHROME } : { channel: 'chrome' }), headless: true })
  const context = await browser.newContext({ viewport: { width: 375, height: 820 } })
  assert.ok((await context.request.post(url + '/api/session', { data: { login, password } })).ok())
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  await page.goto(url + '/#fapesp')
  await page.getByRole('button', { name: original, exact: true }).waitFor()
  await page.getByRole('heading', { name: 'FAPESP', exact: true }).waitFor()
  await page.getByText('Chamadas FAPESP:', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Seguir FAPESP', exact: true }).click()
  await page.getByRole('button', { name: 'Deixar de seguir FAPESP', exact: true }).waitFor()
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

  const mobileNav = page.getByRole('navigation', { name: 'Navegação principal' })
  await mobileNav.getByRole('link', { name: 'Painel' }).click()
  await mobileNav.getByRole('button', { name: 'Fontes' }).click()
  const sourcesDialog = page.getByRole('dialog', { name: 'Minhas fontes' })
  await sourcesDialog.getByRole('searchbox', { name: 'Buscar fontes' }).fill('inexistente')
  await sourcesDialog.getByText('Nenhuma fonte encontrada.').waitFor()
  await sourcesDialog.getByRole('searchbox', { name: 'Buscar fontes' }).fill('FÁPESP')
  await sourcesDialog.getByRole('link', { name: 'FAPESP' }).click()
  await sourcesDialog.waitFor({ state: 'hidden' })
  assert.equal(new URL(page.url()).hash, '#fapesp')
  assert.equal(await mobileNav.getByRole('button', { name: 'Fontes' }).getAttribute('aria-current'), 'page')
  await mobileNav.getByRole('button', { name: 'Fontes' }).click()
  await page.keyboard.press('Escape')
  await sourcesDialog.waitFor({ state: 'hidden' })
  await page.setViewportSize({ width: 320, height: 720 })
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  const navBounds = await mobileNav.boundingBox()
  assert.ok(navBounds && navBounds.y + navBounds.height <= 720.5)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.getByLabel('Menu do perfil').click()
  await page.getByRole('button', { name: 'Preferências', exact: true }).click()
  await page.getByRole('heading', { name: 'Preferências' }).waitFor()
  const following = page.getByRole('region', { name: 'Fontes seguidas' })
  await following.getByRole('button', { name: 'Deixar de seguir FAPESP' }).click()
  await following.getByText('Você ainda não segue fontes.').waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.getByRole('button', { name: 'Voltar ao Radar' }).click()
  await page.setViewportSize({ width: 375, height: 820 })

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
  await page.getByRole('link', { name: 'Tutorial', exact: true }).click()
  await page.getByRole('heading', { name: 'Guia do Radar de Oportunidades' }).waitFor()
  await page.getByRole('link', { name: 'Criar alertas', exact: true }).click()
  assert.equal(new URL(page.url()).hash, '#tutorial/alertas')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'tutorial/alertas')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  async function tutorialImages() {
    const images = await page.getByRole('img').all()
    assert.equal(images.length, 5)
    for (const image of images) {
      await image.scrollIntoViewIfNeeded()
      await image.evaluate(element => element.decode())
    }
    return Promise.all(images.map(image => image.getAttribute('src')))
  }
  const darkImages = await tutorialImages()
  assert.ok(darkImages.every(src => src.includes('-dark')))
  await page.getByRole('button', { name: 'Usar modo claro' }).click()
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light')
  const lightImages = await tutorialImages()
  assert.ok(lightImages.every(src => src.includes('-light')))
  assert.notDeepEqual(lightImages, darkImages)
  await page.reload()
  await page.getByRole('button', { name: 'Usar modo escuro' }).waitFor()
  assert.deepEqual(await tutorialImages(), lightImages)
  await page.getByRole('button', { name: 'Usar modo escuro' }).click()
  assert.deepEqual(await tutorialImages(), darkImages)
  await page.getByRole('link', { name: 'Voltar ao Radar' }).click()
  await page.getByRole('link', { name: 'Painel', exact: true }).waitFor()

  const visitor = await browser.newPage()
  await visitor.goto(url)
  await visitor.getByRole('link', { name: 'Tutorial', exact: true }).click()
  await visitor.getByRole('heading', { name: 'Guia do Radar de Oportunidades' }).waitFor()
  await visitor.getByRole('link', { name: 'Consultar pela API', exact: true }).click()
  await visitor.getByRole('heading', { name: 'Consulte oportunidades pela API' }).waitFor()
  assert.equal(await visitor.getByRole('link', { name: 'Abrir Swagger' }).getAttribute('href'), '/api/docs')
  await visitor.getByRole('link', { name: 'Entrar', exact: true }).click()
  await visitor.getByRole('heading', { name: 'Entrar', exact: true }).waitFor()
  await visitor.goto(url + '/api')
  assert.equal(new URL(visitor.url()).pathname, '/api/docs')
  const healthSummary = visitor.getByText('Consultar saúde da rotina noturna', { exact: true })
  await healthSummary.click({ noWaitAfter: true })
  const healthBlock = visitor.locator('.opblock').filter({ has: healthSummary })
  await healthBlock.getByRole('button', { name: 'Try it out' }).click({ noWaitAfter: true })
  const healthResponse = visitor.waitForResponse(response => new URL(response.url()).pathname === '/health/nightly')
  await healthBlock.getByRole('button', { name: 'Execute' }).click({ noWaitAfter: true })
  assert.equal((await healthResponse).status(), 200)
  await visitor.close()
  await page.goto(url + '/api/docs')
  const tokenSummary = page.getByText('Emitir ou substituir o token de integração', { exact: true })
  await tokenSummary.click({ noWaitAfter: true })
  const tokenBlock = page.locator('.opblock').filter({ has: tokenSummary })
  await tokenBlock.getByRole('button', { name: 'Try it out' }).click({ noWaitAfter: true })
  const tokenResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/profile/api-token'
    && response.request().method() === 'PUT')
  await tokenBlock.getByRole('button', { name: 'Execute' }).click({ noWaitAfter: true })
  const issued = await tokenResponse
  assert.equal(issued.status(), 200)
  const { token } = await issued.json()
  await page.getByRole('button', { name: 'Authorize', exact: true }).click()
  const bearerForm = page.locator('.dialog-ux form').filter({ has: page.getByRole('heading', { name: /bearer/i }) })
  await bearerForm.locator('input').fill(token)
  await bearerForm.getByRole('button', { name: 'Apply credentials', exact: true }).click()
  await bearerForm.getByRole('button', { name: 'Close', exact: true }).click()
  const sourcesSummary = page.getByText('Listar fontes autorizadas', { exact: true })
  await sourcesSummary.click({ noWaitAfter: true })
  const sourcesBlock = page.locator('.opblock').filter({ has: sourcesSummary })
  await sourcesBlock.getByRole('button', { name: 'Try it out' }).click({ noWaitAfter: true })
  const sourcesResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/sources')
  await sourcesBlock.getByRole('button', { name: 'Execute' }).click({ noWaitAfter: true })
  const authorizedSources = await sourcesResponse
  assert.equal(authorizedSources.status(), 200)
  assert.deepEqual((await authorizedSources.json()).sources.map(source => source.id), ['fapesp'])
  assert.equal((await context.request.delete(url + '/api/profile/api-token')).status(), 204)
  console.log('Navegador: cache, carteira, próxima ação e tutorial público nos dois temas, navegação em 320 e 375 px e consulta pelo Swagger.')
} finally {
  await browser?.close()
  if (app) await new Promise(resolve => app.close(resolve))
  await rm(directory, { recursive: true, force: true })
}
