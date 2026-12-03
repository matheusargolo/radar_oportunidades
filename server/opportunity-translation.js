import { dates } from './sources/shared.js'
import { deadlineDay } from './opportunities.js'
import { aggregators } from './opportunity-identity.js'

const dateValue = value => {
  if (typeof value !== 'string') return null
  const day = /^\d{4}-\d{2}-\d{2}T/.test(value) ? value.slice(0, 10) : deadlineDay(value)
  if (!day || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day) return null
  if (/T/.test(value) && (!/(?:Z|[+-]\d{2}:?\d{2})$/.test(value) || !Number.isFinite(Date.parse(value)))) return null
  return /T/.test(value) ? value : day
}
const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
const text = value => typeof value === 'string' && value.trim() ? value.trim() : null

function faperjTimeline(lines) {
  return (lines ?? []).flatMap(label => {
    const normalized = normalize(label)
    const [first, last] = dates(label)
    if (!first) return []
    if (/^(submiss|prazo para submiss)/.test(normalized)) {
      return [{ type: 'submission', label: 'Submissão', start: last ? first : null, end: last ?? first, original: label }]
    }
    const type = /^(publica|lanc)/.test(normalized) ? 'publication' : /^interpos/.test(normalized) ? 'appeal' : 'result'
    return [{ type, label, end: last ?? first, original: label }]
  })
}

function status(value, open) {
  const label = normalize(value)
  if (/cancel|revog/.test(label)) return 'cancelled'
  if (/suspens/.test(label)) return 'suspended'
  if (/a abrir|em breve|previst/.test(label)) return 'upcoming'
  if (/encerrad|fechad|expirad|resultado|julgamento|finalizad|homologad/.test(label)) return 'closed'
  if (open || /^(abert|editais abertos|fluxo continuo)/.test(label)) return 'open'
  return 'unknown'
}

function translate(collectorId, item, record) {
  const details = item.details ?? {}
  const inferredStatus = status(item.statusLabel, item.submissionsOpen)
  const publishedStatus = collectorId === 'petrobras' && !item.submissionsOpen && inferredStatus === 'unknown' ? 'closed' : inferredStatus
  const start = dateValue(record?.opening ?? details['Início do recebimento'] ?? details.Abertura)
  const end = dateValue(item.deadline)
  const continuous = /fluxo continuo|qualquer tempo/.test(normalize(item.statusLabel + ' ' + (details.Prazo ?? '')))
  const fallback = start || end || continuous ? [{ type: 'submission', label: 'Submissão', start, end }] : []
  const schedule = collectorId === 'faperj' ? faperjTimeline(details.Cronograma) : []
  const timeline = (Array.isArray(record?.participation?.timeline) ? record.participation.timeline : schedule)
    .filter(step => step && typeof step.type === 'string' && typeof step.label === 'string')
    .map(step => ({ ...step, start: dateValue(step.start), end: dateValue(step.end) }))
  const issuer = text(details['Agência'] ?? details['Órgão']) ??
    ({ faperj: 'FAPERJ', fapesp: 'FAPESP', capes: 'CAPES', petrobras: 'Petrobras', conexoes: 'Petrobras' })[collectorId]
  const issued = issuer && item.title.match(/\b(edital|chamada)\b.{0,75}?\b(\d{1,5})\s*\/\s*(20\d{2})\b/i)
  const officialIdentifier = issued && !aggregators.has(collectorId)
    ? [normalize(issuer), normalize(issued[1]), Number(issued[2]), issued[3]].join('/') : null
  const documents = (item.links ?? []).filter(link => link?.label && /^https?:\/\//i.test(link.url))
    .map(link => ({ ...link, type: /retifica/i.test(link.label) ? 'amendment' : 'document' }))
  return {
    title: item.title,
    summary: text(record?.summary),
    description: text(item.objective),
    issuers: issuer ? [issuer] : [],
    officialIdentifier,
    officialIdentifiers: item.code ? [{ code: item.code, issuer: issuer ?? null }] : [],
    kind: text(details.Tipo),
    modalities: [text(details.Modalidade)].filter(Boolean),
    topics: [text(details.Tema ?? details['Área'])].filter(Boolean),
    eligibility: text(details['Público']),
    scope: text(details['Região'] ?? details.Abrangência),
    funding: Array.isArray(record?.funding) ? record.funding : [],
    publishedStatus: record?.participation?.officialUrl && !['cancelled', 'suspended'].includes(publishedStatus) ? 'unknown' : publishedStatus,
    officialSchedule: record?.participation?.officialUrl ?? null,
    links: [{ type: aggregators.has(collectorId) ? 'publication' : 'official', label: 'Página da oportunidade', url: item.url }, ...documents],
    participation: { regime: continuous ? 'continuous' : start || end || timeline.some(step => step.type === 'submission') ? 'scheduled' : 'unknown' },
    timeline: (timeline.some(step => step.type === 'submission') ? timeline : [...fallback, ...timeline])
      .map((step, index) => ({ ...step, id: step.id ?? 'step-' + (index + 1) })),
    attributes: details,
    originalDeadline: item.deadline || null,
  }
}

export function translateSource(source) {
  if (source.translationVersion === 1 && source.translation) return source
  const records = new Map((Array.isArray(source.records) ? source.records : []).flatMap(record => record && typeof record === 'object'
    ? [record.id, record.code, record.url].filter(Boolean).map(key => [String(key), record]) : []))
  return { ...source, translationVersion: 1, translation: Object.fromEntries(source.items.map(item => [
    item.id, translate(source.id, item, records.get(item.id) ?? records.get(item.url) ??
      (source.id === 'petrobras' ? records.get(item.id.split('/').at(-1)) : undefined)),
  ])) }
}
