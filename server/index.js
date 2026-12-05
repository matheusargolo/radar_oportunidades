import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createStore } from './store.js'
import { createAuth, sessionToken, validPassword } from './auth.js'
import { authRoutes, readBody, sameOrigin } from './auth-routes.js'
import { createMailer } from './mail.js'
import { opportunityApi } from './opportunity-api.js'
import { alertSources, nightAt } from './alerts.js'
import { analysisRoute } from './analysis.js'
import { apiDocs } from './api-docs.js'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' }

function json(response, code, value) {
  response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(value))
}

function selectedCatalog(catalog, chosen) {
  const items = catalog.items.filter(item => chosen.has(item.sourceId))
  const sources = catalog.sources.filter(source => chosen.has(source.id))
  return { items, sources, syncedAt: sources.map(source => source.syncedAt).filter(Boolean).sort().at(-1) ?? null }
}

export async function startServer({ store = createStore(), auth, sendReset = createMailer(), host = process.env.HOST || '127.0.0.1', port = Number(process.env.PORT || 3000) } = {}) {
  auth ??= await createAuth()
  try { await store.ready?.() } catch (error) { auth.close(); store.close?.(); throw error }
  const sources = store.listSources()
  const availableSourceIds = new Set(sources.map(source => source.id))
  const routeAccount = authRoutes(auth, availableSourceIds, json, sendReset, store.publicSourceId)
  const routeOpportunityApi = opportunityApi({ store, auth, availableSourceIds, json })
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost')
      const path = decodeURIComponent(url.pathname)
      if (await apiDocs(path, request, response, json)) return
      if (request.method === 'GET' && path === '/health/nightly') {
        return json(response, 200, await auth.alerts.health(nightAt(new Date()).day, Boolean(sendReset)))
      }
      if (path.startsWith('/api/v1/')) return await routeOpportunityApi(path, url.searchParams, request, response)
      let user
      if (path.startsWith('/api/')) {
        if (request.method !== 'GET' && !sameOrigin(request)) return json(response, 403, { error: 'Origem não permitida.' })
        user = await auth.user(sessionToken(request))
        if (await routeAccount(path, request, response, user)) return
        if (!user) return json(response, 401, { error: 'Entre para acessar o Radar.' })
      }
      const chosen = new Set((user?.sourceIds ?? []).map(store.publicSourceId).filter(id => availableSourceIds.has(id)))
      const canonical = url.searchParams.get('view') === 'opportunities'
      if (path === '/api/analysis' || path.startsWith('/api/analysis/')) {
        return await analysisRoute({ path, request, response, url, user, store, auth, chosen, json, readBody })
      }
      if (path === '/api/alerts') {
        if (request.method === 'GET') return json(response, 200, { alerts: await auth.alerts.list(user.id), emailEnabled: Boolean(sendReset) })
        if (request.method === 'POST') {
          const alert = await auth.alerts.add(user.id, await readBody(request), saved => alertSources(store, saved))
          return json(response, 200, { alert })
        }
      }
      const alertRoute = path.match(/^\/api\/alerts\/([a-f0-9-]{36})$/)
      if (alertRoute && request.method === 'DELETE') {
        await auth.alerts.remove(user.id, alertRoute[1])
        return json(response, 200, { ok: true })
      }
      if (path === '/api/source-follows' && request.method === 'GET') {
        return json(response, 200, { sourceIds: await auth.alerts.follows(user.id) })
      }
      const followRoute = path.match(/^\/api\/source-follows\/([a-z0-9-]+)$/)
      if (followRoute && ['PUT', 'DELETE'].includes(request.method)) {
        const id = store.publicSourceId(followRoute[1])
        if (request.method === 'DELETE') await auth.alerts.unfollow(user.id, id)
        else {
          if (!availableSourceIds.has(id)) return json(response, 404, { error: 'Fonte desconhecida.' })
          const times = await store.syncTimes()
          const covered = store.collectorIds([id]).filter(portal => times[portal])
          await auth.alerts.follow(user.id, id, covered, Date.now())
        }
        return json(response, 200, { ok: true })
      }
      if (request.method === 'GET' && path === '/api/admin/nightly') {
        if (user.role !== 'admin') return json(response, 403, { error: 'Acesso restrito à administração.' })
        const day = url.searchParams.get('day') ?? nightAt(new Date()).day
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return json(response, 400, { error: 'Informe a data no formato AAAA-MM-DD.' })
        return json(response, 200, await auth.alerts.health(day, Boolean(sendReset), true))
      }
      if (request.method === 'GET' && path === '/api/opportunities') {
        if (!canonical) return json(response, 200, selectedCatalog(store.catalog(await store.read([...chosen])), chosen))
        const source = url.searchParams.get('source')
        if (source && !chosen.has(source)) return json(response, 403, { error: 'Adicione esta fonte ao seu perfil primeiro.' })
        const ids = source ? [source] : [...chosen]
        return json(response, 200, store.opportunities(await store.read(ids), ids))
      }
      if (request.method === 'GET' && path === '/api/sources') {
        return json(response, 200, sources.filter(source => url.searchParams.get('all') === '1' || chosen.has(source.id)))
      }
      const sourceRoute = path.match(/^\/api\/sources\/([a-z0-9-]+)(?:\/(sync|details))?$/)
      const sourceId = sourceRoute?.[1]
      if (sourceId && !store.sourceCatalog(null, sourceId)) {
        return json(response, 404, { error: 'Fonte desconhecida.' })
      }
      if (sourceId && !chosen.has(store.publicSourceId(sourceId)) && url.searchParams.get('explore') !== '1') return json(response, 403, { error: 'Adicione esta fonte ao seu perfil primeiro.' })
      if (request.method === 'GET' && sourceId && !sourceRoute[2]) {
        if (!canonical) return json(response, 200, store.sourceCatalog(await store.read([sourceId]), sourceId))
        const id = store.publicSourceId(sourceId)
        const catalog = store.opportunities(await store.read([id]), [id])
        return json(response, 200, { ...catalog.sources[0], items: catalog.items })
      }
      if (request.method === 'GET' && sourceRoute?.[2] === 'details') {
        try {
          const details = await store.loadDetails(await store.read([sourceId]), sourceId, url.searchParams.get('item'))
          if (details === undefined) return json(response, 404, { error: 'Oportunidade não encontrada.' })
          return json(response, 200, { details })
        } catch {
          return json(response, 502, { error: 'Os detalhes adicionais estão indisponíveis no portal.' })
        }
      }
      if (request.method === 'POST' && (path === '/api/sync' || sourceRoute?.[2] === 'sync')) {
        if (!sourceId && !chosen.size) return json(response, 400, { error: 'Escolha fontes antes de atualizar.' })
        try {
          const { snapshot, failures, updated, updatedSourceIds } = await store.sync(sourceId ?? [...chosen])
          for (const failure of failures) console.error(`Falha em ${failure.name}: ${failure.message}`)
          const failedSources = failures.map(({ id, name }) => ({ id, name }))
          if (!updated) {
            return json(response, 502, { error: sourceId ? 'Não foi possível atualizar esta fonte.' : 'Nenhuma fonte foi atualizada.', failedSources })
          }
          if (!sourceId && url.searchParams.get('summary') === '1') {
            return json(response, 200, { updated, updatedSourceIds, failedSources })
          }
          if (!canonical) {
            const catalog = sourceId ? store.sourceCatalog(snapshot, sourceId) : selectedCatalog(store.catalog(snapshot), chosen)
            return json(response, 200, { ...catalog, failedSources })
          }
          const ids = sourceId ? [store.publicSourceId(sourceId)] : [...chosen]
          const view = store.opportunities(snapshot, ids)
          const catalog = sourceId ? { ...view.sources[0], items: view.items } : view
          return json(response, 200, { ...catalog, failedSources })
        } catch (error) {
          console.error('Falha na sincronização:', error.message)
          return json(response, 500, { error: 'Não foi possível salvar a atualização do catálogo.' })
        }
      }
      if (request.method === 'GET' && path === '/api/backup') {
        const snapshot = await store.read([...chosen])
        if (!snapshot) return json(response, 404, { error: 'Ainda não há uma cópia local.' })
        response.setHeader('Content-Disposition', 'attachment; filename="radar-oportunidades.json"')
        return json(response, 200, store.exportSnapshot(snapshot, [...chosen]))
      }
      const file = resolve(dist, `.${path === '/' ? '/index.html' : path}`)
      if (request.method !== 'GET' || !file.startsWith(dist + sep) || !mime[extname(file)]) {
        return json(response, 404, { error: 'Página não encontrada.' })
      }
      const content = await readFile(file).catch(error => {
        if (error.code !== 'ENOENT' && error.code !== 'EISDIR') throw error
      })
      if (!content) return json(response, 404, { error: 'Página não encontrada.' })
      response.writeHead(200, { 'Content-Type': mime[extname(file)] })
      response.end(content)
    } catch (error) {
      if (error.statusCode) return json(response, error.statusCode, { error: error.message })
      console.error(error.message)
      json(response, error instanceof URIError ? 400 : 500, { error: 'Não foi possível acessar os dados locais.' })
    }
  })
  server.on('close', () => {
    auth.close()
    store.close?.()
  })
  return server.listen(port, host, () => console.log(`Radar de Oportunidades em http://${host}:${server.address().port}`))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const auth = await createAuth()
  const { RADAR_INITIAL_ADMIN_EMAIL: email, RADAR_INITIAL_ADMIN_PASSWORD: password, RADAR_INITIAL_ADMIN_NAME: name } = process.env
  if (email || password) {
    if (!email || !validPassword(password)) throw new Error('Configure o e-mail e a senha inicial do administrador.')
    const result = await auth.createAdmin(email, name || email, password)
    if (result.error && result.code !== 409) throw new Error(result.error)
  }
  await startServer({ auth })
}
