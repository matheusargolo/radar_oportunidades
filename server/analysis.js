import { compilePanelQuery, maxQueryLength } from './opportunity-search.js'
import { resolveIdentity } from './opportunity-identity.js'
import { alertIdentity } from './opportunity-catalog.js'
import { opportunityState } from './opportunities.js'

export const analysisSchema = [
  `CREATE TABLE IF NOT EXISTS radar_analysis_areas (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, query TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS radar_analysis_reviews (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    opportunity_id TEXT NOT NULL, decision TEXT NOT NULL, effort TEXT NOT NULL, updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, opportunity_id)
  )`,
  `CREATE TABLE IF NOT EXISTS radar_analysis_notes (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    opportunity_id TEXT NOT NULL, note TEXT NOT NULL, PRIMARY KEY (user_id, opportunity_id)
  )`,
  `CREATE TABLE IF NOT EXISTS radar_analysis_monitors (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    opportunity_id TEXT NOT NULL, checkpoint TEXT NOT NULL, PRIMARY KEY (user_id, opportunity_id)
  )`,
  `CREATE TABLE IF NOT EXISTS radar_analysis_queries (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    query TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, query)
  )`,
]

const decisions = new Set(['review', 'prioritize', 'watch', 'dismiss'])
const efforts = new Set(['unset', 'low', 'medium', 'high'])
const isTracked = decision => decision === 'prioritize' || decision === 'watch'

function invalid(message) {
  return Object.assign(new Error(message), { statusCode: 400 })
}

export function analysisRepository(db) {
  function reviewRows(userId) {
    return db.all(`SELECT opportunity_id, decision, effort FROM radar_analysis_reviews WHERE user_id=?
      ORDER BY updated_at, opportunity_id`, userId)
  }

  async function reviewDecisions(userId, identity) {
    const decisions = new Map((await reviewRows(userId)).map(row => [resolveIdentity(identity, row.opportunity_id), row.decision]))
    return Object.fromEntries([...decisions].filter(([, decision]) => decision !== 'review'))
  }

  async function read(userId, identity, visible, portfolio = false, portfolioDecision = '') {
    const [area, rows, notes, monitors, queries] = await Promise.all([
      db.get('SELECT query FROM radar_analysis_areas WHERE user_id=?', userId),
      reviewRows(userId),
      portfolio ? db.all('SELECT opportunity_id, note FROM radar_analysis_notes WHERE user_id=?', userId) : [],
      portfolio ? db.all('SELECT opportunity_id, checkpoint FROM radar_analysis_monitors WHERE user_id=?', userId) : [],
      db.all('SELECT query FROM radar_analysis_queries WHERE user_id=? ORDER BY updated_at DESC, query', userId),
    ])
    const byId = Object.fromEntries(notes.map(row => [resolveIdentity(identity, row.opportunity_id), row.note]))
    const reviews = Object.fromEntries(rows.flatMap(row => {
      const id = resolveIdentity(identity, row.opportunity_id)
      return portfolio || visible.has(id) ? [[id, { decision: row.decision, effort: row.effort,
        ...(byId[id] && { note: byId[id] }) }]] : []
    }))
    if (portfolio) {
      const tracked = Object.entries(reviews).filter(([, review]) => portfolioDecision
        ? review.decision === portfolioDecision : isTracked(review.decision))
      return { query: area?.query ?? '', reviews: Object.fromEntries(tracked),
        monitors: Object.fromEntries(monitors.flatMap(row => {
          const id = resolveIdentity(identity, row.opportunity_id)
          return visible.has(id) ? [[id, JSON.parse(row.checkpoint)]] : []
        })),
        unavailable: tracked.filter(([id]) => !visible.has(id)).map(([id, review]) => ({ id, ...review })) }
    }
    return { query: area?.query ?? '', reviews, queries: [...new Set([area?.query, ...queries.map(row => row.query)].filter(Boolean))] }
  }

  async function saveArea(userId, query) {
    if (typeof query !== 'string' || query.length > maxQueryLength) throw invalid('Confira a busca da sua área.')
    query = query.trim()
    try { compilePanelQuery(query) } catch (error) { throw invalid(error.message) }
    return db.transaction(async tx => {
      await tx.run(`INSERT INTO radar_analysis_areas VALUES (?, ?)
        ON CONFLICT(user_id) DO UPDATE SET query=excluded.query`, userId, query)
      if (query) await tx.run(`INSERT INTO radar_analysis_queries VALUES (?, ?, ?)
        ON CONFLICT(user_id, query) DO UPDATE SET updated_at=excluded.updated_at`, userId, query, Date.now())
      await tx.run(`DELETE FROM radar_analysis_queries WHERE user_id=? AND query IN (
        SELECT query FROM radar_analysis_queries WHERE user_id=? ORDER BY updated_at DESC, query LIMIT -1 OFFSET 8)`, userId, userId)
      const rows = await tx.all('SELECT query FROM radar_analysis_queries WHERE user_id=? ORDER BY updated_at DESC, query', userId)
      return { query, queries: rows.map(row => row.query) }
    })
  }

  async function saveReview(userId, id, aliases, body, { preservePriority = false } = {}) {
    const { decision, effort, note } = body ?? {}
    if ((decision === undefined && effort === undefined && note === undefined) ||
      (decision !== undefined && !decisions.has(decision)) ||
      (effort !== undefined && !efforts.has(effort)) ||
      (note !== undefined && (typeof note !== 'string' || note.length > 500))) throw invalid('Confira a decisão, o esforço e a próxima ação.')
    return db.transaction(async tx => {
      const saved = await tx.get(`SELECT decision, effort FROM radar_analysis_reviews WHERE user_id=?
        AND opportunity_id IN (SELECT value FROM json_each(?)) ORDER BY updated_at DESC, opportunity_id DESC LIMIT 1`,
      userId, JSON.stringify([id, ...aliases]))
      const previousNote = await tx.get(`SELECT note FROM radar_analysis_notes WHERE user_id=?
        AND opportunity_id IN (SELECT value FROM json_each(?)) ORDER BY opportunity_id=? DESC LIMIT 1`,
      userId, JSON.stringify([id, ...aliases]), id)
      const text = note?.trim() ?? previousNote?.note ?? ''
      const review = { decision: preservePriority && saved?.decision === 'prioritize' ? saved.decision : decision ?? saved?.decision ?? 'review',
        effort: effort ?? saved?.effort ?? 'unset',
        ...(text && { note: text }) }
      await tx.run('DELETE FROM radar_analysis_notes WHERE user_id=? AND opportunity_id IN (SELECT value FROM json_each(?))',
        userId, JSON.stringify([id, ...aliases]))
      await tx.run(`DELETE FROM radar_analysis_reviews WHERE user_id=? AND opportunity_id IN (SELECT value FROM json_each(?))`,
        userId, JSON.stringify(aliases))
      if (text) await tx.run('INSERT INTO radar_analysis_notes VALUES (?, ?, ?)', userId, id, text)
      if (review.decision === 'review' && review.effort === 'unset' && !text) {
        await tx.run('DELETE FROM radar_analysis_reviews WHERE user_id=? AND opportunity_id=?', userId, id)
      } else {
        await tx.run(`INSERT INTO radar_analysis_reviews VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(user_id, opportunity_id) DO UPDATE SET decision=excluded.decision, effort=excluded.effort, updated_at=excluded.updated_at`,
        userId, id, review.decision, review.effort, Date.now())
      }
      if (!isTracked(review.decision)) {
        await tx.run('DELETE FROM radar_analysis_monitors WHERE user_id=? AND opportunity_id IN (SELECT value FROM json_each(?))',
          userId, JSON.stringify([id, ...aliases]))
      }
      return review
    })
  }

  async function setMonitor(userId, id, aliases, checkpoint) {
    return db.transaction(async tx => {
      await tx.run('DELETE FROM radar_analysis_monitors WHERE user_id=? AND opportunity_id IN (SELECT value FROM json_each(?))',
        userId, JSON.stringify([id, ...aliases]))
      if (checkpoint) await tx.run('INSERT INTO radar_analysis_monitors VALUES (?, ?, ?)', userId, id, JSON.stringify(checkpoint))
      return { checkpoint }
    })
  }

  return { read, reviewDecisions, saveArea, saveReview, setMonitor }
}

export async function analysisRoute({ path, request, response, url, user, store, auth, chosen, json, readBody }) {
  if (request.method === 'PUT' && path === '/api/analysis/area') {
    const body = await readBody(request)
    return json(response, 200, await auth.analysis.saveArea(user.id, body?.query))
  }
  if (request.method === 'GET' && path === '/api/analysis/reviews') {
    const decisions = await auth.analysis.reviewDecisions(user.id, await store.readIdentity())
    return json(response, 200, { decisions })
  }
  const batchId = request.method === 'GET' && path === '/api/analysis' && url.searchParams.get('batch')
  const batch = batchId ? await auth.alerts.batch(user.id, batchId) : null
  if (batchId && !batch) return json(response, 404, { error: 'Este alerta não está disponível.' })
  const source = url.searchParams.get('source')
  const match = path.match(/^\/api\/analysis\/reviews\/(opp-[a-f0-9]{32})$/)
  const monitor = path.match(/^\/api\/analysis\/monitors\/(opp-[a-f0-9]{32})$/)
  const explore = source && url.searchParams.get('explore') === '1' && store.sourceCatalog(null, source) &&
    ((match && ['PATCH', 'PUT'].includes(request.method)) || (monitor && request.method === 'PUT'))
  if (source && !chosen.has(source) && !explore) return json(response, 403, { error: 'Adicione esta fonte ao seu perfil primeiro.' })
  const scopedSource = batch?.source_id ?? source
  const started = performance.now()
  const portfolio = !batch && request.method === 'GET' && path === '/api/analysis' && url.searchParams.get('portfolio') === '1'
  const portfolioDecision = portfolio ? url.searchParams.get('decision') || '' : ''
  if (portfolioDecision && !['prioritize', 'watch', 'dismiss'].includes(portfolioDecision)) throw invalid('Informe uma decisão válida.')
  const portfolioIdentity = portfolio ? await store.readIdentity() : null
  let ids = scopedSource ? [scopedSource] : [...chosen]
  if (portfolio) {
    const decisions = await auth.analysis.reviewDecisions(user.id, portfolioIdentity)
    const relevant = new Set()
    for (const [key, entry] of Object.entries(portfolioIdentity?.entries ?? {})) {
      const decision = decisions[resolveIdentity(portfolioIdentity, entry.id)]
      if (portfolioDecision ? decision === portfolioDecision : isTracked(decision)) {
        relevant.add(store.publicSourceId(JSON.parse(key)[0]))
      }
    }
    ids = store.listSources().map(source => source.id).filter(id => relevant.has(id) && (!scopedSource || id === scopedSource))
  }
  const snapshot = await store.read(ids)
  const identity = snapshot?.opportunityIdentity ?? portfolioIdentity
  const catalog = store.opportunities(snapshot, ids)
  response.setHeader('Server-Timing', 'catalog;dur=' + (performance.now() - started).toFixed(1))
  const visible = new Set(catalog.items.map(item => item.id))
  if (request.method === 'GET' && path === '/api/analysis') {
    if (batch) {
      const aliases = alertIdentity(snapshot)
      const notified = new Set(JSON.parse(batch.opportunity_keys).map(key => aliases[key] ?? key))
      catalog.items = catalog.items.filter(item => notified.has(item.id))
      return json(response, 200, { catalog, batch: { day: batch.day, total: notified.size },
        ...await auth.analysis.read(user.id, identity, new Set(catalog.items.map(item => item.id))) })
    }
    const analysis = await auth.analysis.read(user.id, identity, visible, portfolio, portfolioDecision)
    if (portfolio) catalog.items = catalog.items.filter(item => Boolean(analysis.reviews[item.id]))
    return json(response, 200, { catalog, ...analysis })
  }
  if (match && ['PATCH', 'PUT'].includes(request.method)) {
    const id = resolveIdentity(identity, match[1])
    if (!visible.has(id)) return json(response, 404, { error: 'Oportunidade fora do catálogo das suas fontes.' })
    const aliases = Object.keys(identity?.redirects ?? {}).filter(key => resolveIdentity(identity, key) === id)
    const quick = request.method === 'PUT'
    return json(response, 200, await auth.analysis.saveReview(user.id, id, aliases,
      quick ? { decision: 'watch' } : await readBody(request), { preservePriority: quick }))
  }
  if (request.method === 'DELETE' && match) {
    const id = resolveIdentity(identity, match[1])
    const aliases = Object.keys(identity?.redirects ?? {}).filter(key => resolveIdentity(identity, key) === id)
    return json(response, 200, await auth.analysis.saveReview(user.id, id, aliases, { decision: 'review', effort: 'unset', note: '' }))
  }
  if (request.method === 'PUT' && monitor) {
    const id = resolveIdentity(identity, monitor[1])
    const item = catalog.items.find(item => item.id === id)
    if (!item) return json(response, 404, { error: 'Oportunidade fora do catálogo das suas fontes.' })
    const body = await readBody(request)
    if (typeof body.enabled !== 'boolean') throw invalid('Informe se quer acompanhar alterações.')
    const aliases = Object.keys(identity?.redirects ?? {}).filter(key => resolveIdentity(identity, key) === id)
    return json(response, 200, await auth.analysis.setMonitor(user.id, id, aliases,
      body.enabled ? opportunityState(item) : null))
  }
  return json(response, 404, { error: 'Página não encontrada.' })
}
