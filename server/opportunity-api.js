import { compilePanelQuery, indexPanelCatalog, maxQueryLength, searchPanel } from './opportunity-search.js'

const scalarParameters = ['q', 'availability', 'deadlineFrom', 'deadlineTo', 'page', 'limit']

function validDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function positiveInteger(value) {
  const number = Number(value)
  return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(number) ? number : NaN
}

function filters(params) {
  for (const name of new Set(params.keys())) {
    if (name === 'source') continue
    if (!scalarParameters.includes(name) || params.getAll(name).length !== 1) {
      return { error: 'Há um parâmetro desconhecido ou repetido.' }
    }
  }
  const q = params.get('q') ?? ''
  if (q.length > maxQueryLength) return { error: `q deve ter até ${maxQueryLength} caracteres.` }
  const availability = params.get('availability') ?? 'open'
  if (!['open', 'closed', 'all'].includes(availability)) return { error: 'availability deve ser open, closed ou all.' }
  const page = positiveInteger(params.get('page') ?? '1')
  const limit = positiveInteger(params.get('limit') ?? '25')
  if (!Number.isSafeInteger(page) || !Number.isSafeInteger(limit) || limit > 100 || !Number.isSafeInteger(page * limit)) {
    return { error: 'Use page a partir de 1 e limit entre 1 e 100.' }
  }
  const from = params.get('deadlineFrom')
  const to = params.get('deadlineTo')
  if ((from !== null && !validDay(from)) || (to !== null && !validDay(to)) || (from && to && from > to)) {
    return { error: 'Informe um intervalo válido em deadlineFrom e deadlineTo usando AAAA-MM-DD.' }
  }
  try {
    return { query: compilePanelQuery(q), availability, page, limit, from, to }
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return { error: error.message, code: 'invalid_query' }
  }
}

function searchResult({ item, source, day, open }) {
  const { id, sourceId, portalId, portalName, title, code, objective, statusLabel, deadline, url, details, links } = item
  return {
    id, sourceId, sourceName: source.name, portalId: portalId ?? null, portalName: portalName ?? null,
    title, code, objective, statusLabel, open, deadline: deadline || null, deadlineDay: day || null,
    url, details: details ?? {}, links: links ?? [],
  }
}

function sourceMetadata({ id, name, url, syncedAt, portals }) {
  return { id, name, url, syncedAt, portals: portals ?? [] }
}

export function opportunityApi({ store, auth, availableSourceIds, json }) {
  return async (path, params, request, response) => {
    const sendError = (status, code, error) => json(response, status, { code, error })
    if (path !== '/api/v1/opportunities' && path !== '/api/v1/sources') {
      return sendError(404, 'not_found', 'Página não encontrada.')
    }
    if (request.method !== 'GET') {
      response.setHeader('Allow', 'GET')
      return sendError(405, 'method_not_allowed', 'Método não permitido.')
    }
    const token = request.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1]
    const user = token && await auth.apiUser(token)
    if (!user) {
      response.setHeader('WWW-Authenticate', 'Bearer realm="Radar"')
      return sendError(401, 'invalid_token', 'Informe um token de API válido no cabeçalho Authorization.')
    }

    const chosen = [...new Set((user.sourceIds ?? []).map(store.publicSourceId).filter(id => availableSourceIds.has(id)))]
    if (path === '/api/v1/sources') {
      const snapshot = await store.read(chosen)
      const sources = chosen.map(id => sourceMetadata(store.sourceCatalog(snapshot, id)))
      return json(response, 200, { sources })
    }

    const options = filters(params)
    if (options.error) return sendError(400, options.code ?? 'invalid_parameters', options.error)
    const requested = [...new Set(params.getAll('source'))]
    if (requested.some(id => !availableSourceIds.has(id))) {
      return sendError(400, 'invalid_source', 'Informe os IDs das fontes disponibilizados pela API.')
    }
    if (requested.some(id => !chosen.includes(id))) {
      return sendError(403, 'source_not_allowed', 'A fonte solicitada não está selecionada nas Preferências da conta.')
    }

    const selected = new Set(requested.length ? requested : chosen)
    const catalog = store.catalog(await store.read([...selected]))
    catalog.sources = catalog.sources.filter(source => selected.has(source.id))
    catalog.items = catalog.items.filter(item => selected.has(item.sourceId))
    const { query, page, limit, availability, from, to } = options
    const asOf = new Date()
    const index = indexPanelCatalog(catalog).filter(({ day }) =>
      (!from && !to) || (day && (!from || day >= from) && (!to || day <= to)))
    const results = searchPanel(index, { query, openOnly: availability === 'open' }, asOf)
      .filter(result => availability !== 'closed' || !result.open)
    return json(response, 200, {
      asOf: asOf.toISOString(), page, limit, total: results.length,
      nextPage: page * limit < results.length ? page + 1 : null,
      sources: catalog.sources.map(sourceMetadata),
      items: results.slice((page - 1) * limit, page * limit).map(searchResult),
    })
  }
}
