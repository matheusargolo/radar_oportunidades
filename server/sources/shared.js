import { loadBuffer } from 'cheerio'

export const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim()

export async function page(fetch, url, { timeout = 18_000, redirect = 'follow' } = {}) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeout), redirect })
  if (!response.ok) throw new Error(`A origem respondeu com HTTP ${response.status}.`)
  const charset = response.headers.get('content-type')?.match(/charset=([^;\s]+)/i)?.[1].replace(/^["']|["']$/g, '')
  const $ = loadBuffer(Buffer.from(await response.arrayBuffer()), {
    encoding: { transportLayerEncodingLabel: charset },
  })
  return { $, url: response.url || url }
}

export async function data(fetch, url, timeout = 18_000) {
  const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(timeout) })
  if (response.status === 204) return null
  if (!response.ok) throw new Error(`A origem respondeu com HTTP ${response.status}.`)
  return response.json()
}

export function link(href, base) {
  if (!href || !URL.canParse(href, base)) return ''
  const url = new URL(href, base)
  return ['http:', 'https:'].includes(url.protocol) ? url.href : ''
}

export function dates(text) {
  return [...clean(text).matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g)].map(([, d, m, y]) =>
    `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  ).filter(day => Number.isFinite(Date.parse(day)) && new Date(day).toISOString().startsWith(day))
}

export function deadlineOf(text) {
  return dates(text).at(-1) ?? ''
}

const dateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
export const today = () => dateFormatter.format(new Date())

export function withinWindow(deadline, start) {
  const date = today()
  return !!deadline && deadline.slice(0, 10) >= date && (!start || start.slice(0, 10) <= date)
}

export function opportunity(fields) {
  const { url, code = '', deadline = '', submissionsOpen, statusLabel, details, links, ...rest } = fields
  return {
    id: clean(fields.id || code || url),
    code: clean(code),
    title: clean(rest.title),
    objective: String(rest.objective ?? '').split(/\r?\n/).map(clean).filter(Boolean).join('\n'),
    statusLabel: clean(statusLabel || (submissionsOpen ? 'Inscrições abertas' : deadline && !withinWindow(deadline) ? 'Inscrições encerradas' : 'Consulte o edital')),
    deadline: clean(deadline),
    submissionsOpen: submissionsOpen === true,
    url,
    ...(details ? { details } : {}),
    ...(links?.length ? { links } : {}),
  }
}

export function result(entries, { allowEmpty = false, disambiguateCodes = false } = {}) {
  const records = entries.filter(entry => entry?.url && clean(entry.title))
  const codeUrls = new Map()
  if (disambiguateCodes) {
    for (const { code, url } of records) {
      if (!code) continue
      if (!codeUrls.has(code)) codeUrls.set(code, new Set())
      codeUrls.get(code).add(url)
    }
  }
  const byId = new Map()
  for (const entry of records) {
    const item = opportunity(!entry.id && codeUrls.get(entry.code)?.size > 1 ? { ...entry, id: entry.url } : entry)
    const previous = byId.get(item.id)
    if (previous && previous.url !== item.url) throw new Error('A listagem repetiu um identificador com endereços incompatíveis.')
    byId.set(item.id, item)
  }
  const items = [...byId.values()]
  if (!items.length && !allowEmpty) throw new Error('A listagem esperada não foi encontrada.')
  if (!items.length && entries.length) throw new Error('A listagem contém registros que não puderam ser lidos.')
  return { items, records, diagnostics: { candidates: entries.length, discarded: entries.length - records.length, repeated: records.length - items.length } }
}

export function documentLinks($, nodes, base) {
  const documents = nodes.toArray().flatMap(node => {
    const anchor = $(node)
    const url = link(anchor.attr('href'), base)
    const label = clean(anchor.text()) || clean(anchor.attr('aria-label') || anchor.attr('title'))
    return url && label ? [[url, { url, label }]] : []
  })
  return [...new Map(documents).values()]
}

export function directLinks($, nodes, base, match, extract = () => ({})) {
  return nodes.toArray().flatMap(element => {
    const a = $(element)
    const title = clean(a.text())
    const url = link(a.attr('href'), base)
    return url && title && match.test(title) ? [{ title, url, ...extract(a, title, url) }] : []
  })
}
