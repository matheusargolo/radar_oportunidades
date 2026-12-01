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
  if (!item.submissionsOpen) return false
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
