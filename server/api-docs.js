import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openapi } from './openapi.js'

const swaggerDir = dirname(fileURLToPath(import.meta.resolve('swagger-ui-dist')))
const assets = new Map([
  ['/api/docs/swagger-ui.css', ['swagger-ui.css', 'text/css; charset=utf-8']],
  ['/api/docs/swagger-ui-bundle.js', ['swagger-ui-bundle.js', 'text/javascript; charset=utf-8']],
])
const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>API do Radar de Oportunidades</title>
  <link rel="stylesheet" href="/api/docs/swagger-ui.css">
  <script defer src="/api/docs/swagger-ui-bundle.js"></script>
  <script defer src="/api/docs/setup.js"></script>
</head>
<body><div id="swagger-ui"></div></body>
</html>`
const setup = `SwaggerUIBundle({
  url: '/api/openapi.json',
  dom_id: '#swagger-ui',
  deepLinking: true,
  docExpansion: 'list',
  filter: true,
  persistAuthorization: false,
  validatorUrl: null,
  withCredentials: true
})`

export async function apiDocs(path, request, response, json) {
  if (request.method !== 'GET') return false
  if (path === '/api' || path === '/api/') {
    response.writeHead(302, { Location: '/api/docs', 'Cache-Control': 'no-store' })
    response.end()
  } else if (path === '/api/docs' || path === '/api/docs/') {
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
      'X-Content-Type-Options': 'nosniff',
    })
    response.end(html)
  } else if (path === '/api/openapi.json') {
    json(response, 200, openapi)
  } else if (path === '/api/docs/setup.js') {
    response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' })
    response.end(setup)
  } else {
    const asset = assets.get(path)
    if (!asset) return false
    const [filename, type] = asset
    const data = await readFile(resolve(swaggerDir, filename))
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'public, max-age=3600' })
    response.end(data)
  }
  return true
}
