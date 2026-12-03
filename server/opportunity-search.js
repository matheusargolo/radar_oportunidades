import { acceptsProposal, compareDeadlines, deadlineDay, opportunityState, opportunityStatus } from './opportunities.js'

export const maxQueryLength = 300

const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLowerCase().replace(/\s+/g, ' ').trim()
const operators = new Map([
  ['OR', 'or'], ['OU', 'or'], ['|', 'or'],
  ['AND', 'and'], ['E', 'and'],
  ['NOT', 'not'], ['NÃO', 'not'], ['-', 'not'],
  ['(', 'left'], [')', 'right'],
])
const fields = new Map([['fonte', 'source'], ['titulo', 'title'], ['codigo', 'code'], ['status', 'status']])
const weights = { title: 5, code: 5, source: 3, status: 2, content: 1 }
const miss = -1

export function compilePanelQuery(query) {
  const tokens = query.match(/"[^"]*"|[()|"-]|[^\s"()|:-][^\s"()|:]*:?|:/gu) ?? []
  let cursor = 0
  const type = () => operators.get(tokens[cursor]) ?? (cursor < tokens.length ? 'term' : 'end')
  const take = kind => type() === kind && Boolean(tokens[cursor++])
  const fail = message => { throw new SyntaxError(message) }

  function term() {
    if (take('not')) {
      const operand = term()
      return document => operand(document) === miss ? 0 : miss
    }
    if (take('left')) {
      const group = alternatives()
      if (!take('right')) fail('Feche o grupo com um parêntese.')
      return group
    }
    if (type() !== 'term') fail('Informe um termo após o operador.')
    let value = tokens[cursor++]
    let field
    if (value.endsWith(':')) {
      field = fields.get(normalize(value.slice(0, -1)))
      if (!field) fail('Use fonte:, título:, código: ou status: para buscar por campo.')
      if (type() !== 'term') fail('Informe o valor do campo.')
      value = tokens[cursor++]
    }
    if (value === '"') fail('Feche a frase com aspas.')
    if (value.startsWith('"')) value = value.slice(1, -1)
    const normalized = normalize(value)
    if (!normalized) fail('Informe um termo entre as aspas.')
    const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const startBoundary = /^[\p{L}\p{N}]/u.test(normalized) ? '(?<![\\p{L}\\p{N}])' : ''
    const endBoundary = /[\p{L}\p{N}]$/u.test(normalized) ? '(?![\\p{L}\\p{N}])' : ''
    const pattern = new RegExp(startBoundary + escaped + endBoundary, 'u')
    const searchedFields = field ? [field] : Object.keys(weights)
    return document => {
      let score = miss
      for (const key of searchedFields) {
        if (pattern.test(document[key])) score = Math.max(score, weights[key])
      }
      return score
    }
  }

  function conjunction() {
    const terms = [term()]
    while (!['or', 'right', 'end'].includes(type())) {
      take('and')
      terms.push(term())
    }
    return document => {
      let total = 0
      for (const check of terms) {
        const score = check(document)
        if (score === miss) return miss
        total += score
      }
      return total
    }
  }

  function alternatives() {
    const groups = [conjunction()]
    while (take('or')) groups.push(conjunction())
    return document => Math.max(...groups.map(check => check(document)))
  }

  if (!tokens.length) return () => 0
  const search = alternatives()
  if (type() !== 'end') fail('Revise os parênteses da busca.')
  return search
}

export function indexPanelCatalog(catalog) {
  const sources = new Map(catalog.sources.map(source => [source.id, source]))
  return catalog.items.map(item => {
    const source = sources.get(item.sourceId)
    return {
      item, source, day: deadlineDay(item.deadline),
      document: {
        title: normalize(item.title),
        code: normalize(item.code),
        source: normalize(item.origins?.flatMap(origin => [origin.sourceName, origin.sourceId, origin.portalName]).join(' ') ?? [source.name, source.id].join(' ')),
        status: normalize(item.statusLabel),
        content: normalize([item.objective, item.portalName, ...Object.values(item.details ?? {}).flat()].join(' ')),
      },
    }
  })
}

export function searchPanel(index, { query, sourceId, openOnly }, now = new Date()) {
  return index.flatMap(entry => {
    if (sourceId && !(entry.item.sourceIds ?? [entry.item.sourceId]).includes(sourceId)) return []
    const open = acceptsProposal(entry.item, now)
    if (openOnly && !open) return []
    const canonical = entry.item.participation
    const statusText = canonical ? opportunityStatus(entry.item, now) : entry.item.statusLabel
    const score = query(canonical ? { ...entry.document, status: normalize(statusText) } : entry.document)
    const deadline = canonical ? opportunityState(entry.item, now).deadline : entry.item.deadline
    return score === miss ? [] : [{ ...entry, score, open, statusText, deadline, day: deadlineDay(deadline) }]
  }).sort((a, b) => b.score - a.score || Number(b.open) - Number(a.open) ||
    (a.item.participation && b.item.participation ? compareDeadlines(a.deadline, b.deadline) :
      (a.day || '9999').localeCompare(b.day || '9999')) || a.item.title.localeCompare(b.item.title, 'pt-BR') ||
    a.item.sourceId.localeCompare(b.item.sourceId) || a.item.id.localeCompare(b.item.id))
}
