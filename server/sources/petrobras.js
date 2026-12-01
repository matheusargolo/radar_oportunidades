const PORTAL_URL = 'https://sigitec-competitividade.petrobras.com.br/v2/public/opportunities'
export const LIST_URL = new URL('/v2/ms-authorization/opportunity/getAllPublicOpportunities', PORTAL_URL).href
const statusLabels = {
  A: 'Aberta para envio de proposta',
  J: 'Julgamento',
  R: 'Resultado',
  F: 'Finalizada',
  CC: 'Cancelada',
}

export function normalizeOpportunities(payload) {
  if (!Array.isArray(payload)) throw new Error('Formato de catálogo inesperado.')
  const items = new Map()
  for (const row of payload) {
    if (!row || !/^\d+$/.test(String(row.id)) || typeof row.titleOP !== 'string' || !row.titleOP.trim()) {
      throw new Error('Registro sem identificador ou título válido.')
    }
    const status = String(row.status ?? '').trim()
    const route = row.nodeBackend ? 'opportunitysigitec' : 'opportunity'
    const id = `${route}/${row.id}`
    items.set(id, {
      id,
      code: String(row.numberOP ?? '').trim(),
      title: row.titleOP.trim(),
      objective: typeof row.objective === 'string' ? row.objective : '',
      statusLabel: statusLabels[status] ?? (status || 'Não informado'),
      submissionsOpen: status === 'A',
      deadline: typeof row.deadlineSubmissionOfProposal === 'string' ? row.deadlineSubmissionOfProposal.trim() : '',
      ...(row.publicationDate && { details: { Publicação: row.publicationDate } }),
      url: new URL(`/v2/public/${id}`, PORTAL_URL).href,
    })
  }
  return [...items.values()]
}

export const petrobras = {
  id: 'petrobras',
  name: 'SIGITEC Petrobras',
  url: PORTAL_URL,
  restoreLegacy({ syncedAt, items, records }) {
    return {
      syncedAt,
      records,
      items: items.map(({ status, url, ...item }) => ({
        ...item,
        id: new URL(url).pathname.replace('/v2/public/', ''),
        url,
        submissionsOpen: status === 'A',
      })),
    }
  },
  async collect({ fetch }) {
    const response = await fetch(LIST_URL, {
      headers: { Accept: 'application/json', Referer: PORTAL_URL },
      signal: AbortSignal.timeout(90_000),
    })
    if (!response.ok) throw new Error(`O portal respondeu com HTTP ${response.status}.`)
    const records = await response.json()
    const items = normalizeOpportunities(records)
    if (!items.length) throw new Error('O portal devolveu uma lista vazia.')
    return { items, records }
  },
}
