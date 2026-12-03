import { compilePanelQuery, maxQueryLength } from './opportunity-search.js'
import { resolveIdentity } from './opportunity-identity.js'

export const analysisTables = {
  radar_analysis_areas: ['user_id', 'query'],
  radar_analysis_reviews: ['user_id', 'opportunity_id', 'decision', 'effort', 'updated_at'],
}

export const analysisSchema = [
  `CREATE TABLE IF NOT EXISTS radar_analysis_areas (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, query TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS radar_analysis_reviews (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    opportunity_id TEXT NOT NULL, decision TEXT NOT NULL, effort TEXT NOT NULL, updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, opportunity_id)
  )`,
]

const decisions = new Set(['review', 'prioritize', 'watch', 'dismiss'])
const efforts = new Set(['unset', 'low', 'medium', 'high'])

function invalid(message) {
  return Object.assign(new Error(message), { statusCode: 400 })
}

export function analysisRepository(db) {
  async function read(userId, identity, visible) {
    const [area, rows] = await Promise.all([
      db.get('SELECT query FROM radar_analysis_areas WHERE user_id=?', userId),
      db.all(`SELECT opportunity_id, decision, effort FROM radar_analysis_reviews WHERE user_id=?
        ORDER BY updated_at, opportunity_id`, userId),
    ])
    const reviews = Object.fromEntries(rows.flatMap(row => {
      const id = resolveIdentity(identity, row.opportunity_id)
      return visible.has(id) ? [[id, { decision: row.decision, effort: row.effort }]] : []
    }))
    return { query: area?.query ?? '', reviews }
  }

  async function saveArea(userId, query) {
    if (typeof query !== 'string' || query.length > maxQueryLength) throw invalid('Confira a busca da sua área.')
    query = query.trim()
    try { compilePanelQuery(query) } catch (error) { throw invalid(error.message) }
    await db.run(`INSERT INTO radar_analysis_areas VALUES (?, ?)
      ON CONFLICT(user_id) DO UPDATE SET query=excluded.query`, userId, query)
    return { query }
  }

  async function saveReview(userId, id, aliases, body) {
    const { decision, effort } = body ?? {}
    if ((decision === undefined && effort === undefined) ||
      (decision !== undefined && !decisions.has(decision)) ||
      (effort !== undefined && !efforts.has(effort))) throw invalid('Confira a decisão e o esforço.')
    return db.transaction(async tx => {
      const saved = await tx.get(`SELECT decision, effort FROM radar_analysis_reviews WHERE user_id=?
        AND opportunity_id IN (SELECT value FROM json_each(?)) ORDER BY updated_at DESC, opportunity_id DESC LIMIT 1`,
      userId, JSON.stringify([id, ...aliases]))
      const review = { decision: decision ?? saved?.decision ?? 'review', effort: effort ?? saved?.effort ?? 'unset' }
      await tx.run(`DELETE FROM radar_analysis_reviews WHERE user_id=? AND opportunity_id IN (SELECT value FROM json_each(?))`,
        userId, JSON.stringify(aliases))
      if (review.decision === 'review' && review.effort === 'unset') {
        await tx.run('DELETE FROM radar_analysis_reviews WHERE user_id=? AND opportunity_id=?', userId, id)
      } else {
        await tx.run(`INSERT INTO radar_analysis_reviews VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(user_id, opportunity_id) DO UPDATE SET decision=excluded.decision, effort=excluded.effort, updated_at=excluded.updated_at`,
        userId, id, review.decision, review.effort, Date.now())
      }
      return review
    })
  }

  return { read, saveArea, saveReview }
}

export async function analysisRoute({ path, request, response, url, user, store, auth, chosen, json, readBody }) {
  if (request.method === 'PUT' && path === '/api/analysis/area') {
    const body = await readBody(request)
    return json(response, 200, await auth.analysis.saveArea(user.id, body?.query))
  }
  const source = url.searchParams.get('source')
  if (source && !chosen.has(source)) return json(response, 403, { error: 'Adicione esta fonte ao seu perfil primeiro.' })
  const ids = source ? [source] : [...chosen]
  const snapshot = await store.read(ids)
  const identity = snapshot?.opportunityIdentity
  const catalog = store.opportunities(snapshot, ids)
  const visible = new Set(catalog.items.map(item => item.id))
  if (request.method === 'GET' && path === '/api/analysis') {
    return json(response, 200, { catalog, ...await auth.analysis.read(user.id, identity, visible) })
  }
  const match = path.match(/^\/api\/analysis\/reviews\/(opp-[a-f0-9]{32})$/)
  if (request.method === 'PATCH' && match) {
    const id = resolveIdentity(identity, match[1])
    if (!visible.has(id)) return json(response, 404, { error: 'Oportunidade fora do catálogo das suas fontes.' })
    const aliases = Object.keys(identity?.redirects ?? {}).filter(key => resolveIdentity(identity, key) === id)
    return json(response, 200, await auth.analysis.saveReview(user.id, id, aliases, await readBody(request)))
  }
  return json(response, 404, { error: 'Página não encontrada.' })
}
