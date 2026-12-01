import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { PORTAL_URL } from './opportunities.js'
import { createStore } from './store.js'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' }

function json(response, code, value) {
  response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(value))
}

function summary(snapshot) {
  return { source: PORTAL_URL, syncedAt: snapshot?.syncedAt ?? null, items: snapshot?.items ?? [] }
}

export function startServer({ store = createStore(), host = process.env.HOST || '127.0.0.1', port = Number(process.env.PORT || 3000) } = {}) {
  const server = createServer(async (request, response) => {
    try {
      const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
      if (request.method === 'GET' && path === '/api/opportunities') {
        return json(response, 200, summary(await store.read()))
      }
      if (request.method === 'POST' && path === '/api/sync') {
        if (request.headers['sec-fetch-site'] === 'cross-site') return json(response, 403, { error: 'Origem não permitida.' })
        try {
          return json(response, 200, summary(await store.sync()))
        } catch (error) {
          console.error('Falha na sincronização:', error.message)
          return json(response, 502, { error: 'Não foi possível atualizar pelo portal da Petrobras. Tente novamente mais tarde.' })
        }
      }
      if (request.method === 'GET' && path === '/api/backup') {
        const snapshot = await store.read()
        if (!snapshot) return json(response, 404, { error: 'Ainda não há uma cópia local.' })
        response.setHeader('Content-Disposition', 'attachment; filename="oportunidades-petrobras.json"')
        return json(response, 200, snapshot)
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
      console.error(error.message)
      json(response, error instanceof URIError ? 400 : 500, { error: 'Não foi possível acessar os dados locais.' })
    }
  })
  return server.listen(port, host, () => console.log(`Radar de Oportunidades em http://${host}:${server.address().port}`))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) startServer()
