export const PORTAL_URL = 'https://sigitec-competitividade.petrobras.com.br/v2/public/opportunities'
export const LIST_URL = new URL('/v2/ms-authorization/opportunity/getAllPublicOpportunities', PORTAL_URL).href
const statusLabels = {
  A: 'Aberta para envio de proposta',
  J: 'Julgamento',
  R: 'Resultado',
  F: 'Finalizada',
  CC: 'Cancelada',
}

const brasiliaDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
const formatDate = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', dateStyle: 'short' })
const exactTime = /T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:?\d{2})$/i

export function deadlineDay(deadline) {
  if (!deadline) return ''
  if (exactTime.test(deadline) && Number.isFinite(Date.parse(deadline))) {
    return brasiliaDate.format(new Date(deadline))
  }
  const iso = deadline.match(/^(\d{4}-\d{2}-\d{2})(?:$|[T ])/)
  const br = deadline.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  return iso?.[1] ?? (br ? `${br[3]}-${br[2]}-${br[1]}` : '')
}

export function acceptsProposal(item, now = new Date()) {
  if (item.status !== 'A') return false
  const deadline = item.deadline
  const date = deadlineDay(deadline)
  if (!date) return true
  if (exactTime.test(deadline)) return now.getTime() <= Date.parse(deadline)
  return brasiliaDate.format(now) <= date
}

export function displayDeadline(deadline) {
  const date = deadlineDay(deadline)
  return date && Number.isFinite(Date.parse(date)) ? formatDate.format(new Date(date)) : 'Sem prazo informado'
}

export function normalizeOpportunities(payload) {
  if (!Array.isArray(payload)) throw new Error('A Petrobras retornou um formato de catálogo inesperado.')

  const items = new Map()
  for (const row of payload) {
    if (!row || !/^\d+$/.test(String(row.id)) || typeof row.titleOP !== 'string' || !row.titleOP.trim()) {
      throw new Error('A Petrobras retornou um registro sem identificador ou título válido.')
    }
    const status = String(row.status ?? '').trim()
    const route = row.nodeBackend ? 'opportunitysigitec' : 'opportunity'
    const item = {
      id: String(row.id),
      code: String(row.numberOP ?? '').trim(),
      title: row.titleOP.trim(),
      objective: typeof row.objective === 'string' ? row.objective : '',
      status,
      statusLabel: statusLabels[status] ?? (status || 'Não informado'),
      deadline: typeof row.deadlineSubmissionOfProposal === 'string' ? row.deadlineSubmissionOfProposal.trim() : '',
      url: new URL(`/v2/public/${route}/${row.id}`, PORTAL_URL).href,
    }
    items.set(`${route}/${row.id}`, item)
  }
  return [...items.values()]
}
