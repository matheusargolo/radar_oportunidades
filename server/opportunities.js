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
  if (item.participation) return opportunityState(item, now).status === 'open'
  if (!item.submissionsOpen) return false
  const deadline = item.deadline
  const date = deadlineDay(deadline)
  if (!date) return true
  if (exactTime.test(deadline)) return now.getTime() <= Date.parse(deadline)
  return brasiliaDate.format(now) <= date
}

function compare(value, now) {
  if (exactTime.test(value)) return Math.sign(now.getTime() - Date.parse(value))
  return Math.sign(brasiliaDate.format(now).localeCompare(value))
}

export function compareDeadlines(left, right) {
  return (deadlineDay(left) || '9999-12-31').localeCompare(deadlineDay(right) || '9999-12-31') ||
    (exactTime.test(left) && exactTime.test(right) ? Date.parse(left) - Date.parse(right) : 0)
}

export function opportunityState(item, now = new Date()) {
  const { publishedStatus, participation, timeline = [] } = item
  if (!participation) return { status: acceptsProposal(item, now) ? 'open' : 'unknown', deadline: item.deadline || null }
  if (['cancelled', 'suspended'].includes(publishedStatus)) return { status: publishedStatus, deadline: null }
  if (participation.conflict) return { status: 'unknown', deadline: null }
  const entries = timeline.filter(step => step.type === 'submission' && !step.requires?.length)
  const active = entries.filter(step => (!step.start || compare(step.start, now) >= 0) &&
    (!step.end || compare(step.end, now) <= 0))
  const firstDeadline = steps => steps.map(step => step.end).filter(Boolean)
    .sort(compareDeadlines)[0] ?? null
  const canInferOpening = Boolean(item.scheduleSource) || active.some(step => step.start)
  if (active.length && !['closed', 'upcoming'].includes(publishedStatus) && (canInferOpening || publishedStatus === 'open')) {
    return { status: 'open', deadline: firstDeadline(active) }
  }
  const upcoming = entries.filter(step => step.start && compare(step.start, now) < 0)
  if (upcoming.length && publishedStatus !== 'closed') return { status: 'upcoming', deadline: firstDeadline(upcoming) }
  if (publishedStatus === 'open' && !entries.length) return { status: 'open', deadline: null }
  if (timeline.some(step => step.requires?.length && step.end && compare(step.end, now) <= 0)) {
    return { status: 'inProgress', deadline: null }
  }
  if (publishedStatus === 'upcoming') return { status: 'upcoming', deadline: firstDeadline(entries) }
  return { status: publishedStatus === 'closed' || entries.some(step => step.end && compare(step.end, now) > 0)
    ? 'closed' : 'unknown', deadline: firstDeadline(entries) }
}

const labels = {
  open: 'Inscrições abertas', upcoming: 'Inscrições futuras', inProgress: 'Processo em andamento',
  suspended: 'Suspensa', cancelled: 'Cancelada', closed: 'Inscrições encerradas', unknown: 'Disponibilidade indeterminada',
}

export function opportunityStatus(item, now) {
  if (!item.participation) return item.statusLabel
  const { status } = opportunityState(item, now)
  return status === 'open' && item.participation.regime === 'continuous' ? 'Fluxo contínuo' : labels[status]
}

export function displayOpportunityDate(value) {
  if (!exactTime.test(value)) return displayDeadline(value)
  const [, day, time, offset] = value.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}).*(Z|[+-]\d{2}:?\d{2})$/) ?? []
  return day ? displayDeadline(day) + ' às ' + time + ' ' + (offset === 'Z' ? 'UTC' : 'UTC' + offset) : displayDeadline(value)
}

export function displayDeadline(deadline) {
  const date = deadlineDay(deadline)
  return date && Number.isFinite(Date.parse(date)) ? formatDate.format(new Date(date)) : 'Sem prazo informado'
}
