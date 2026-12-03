import { load } from 'cheerio'
import { clean, link, result, today, withinWindow } from './shared.js'
const url = 'https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/topic-search'
const endpoint = 'https://api.tech.ec.europa.eu/search-api/prod/rest/search'
const programme = '43108390'
const pageSize = 100
const iso = value => clean(value).replace(/([+-]\d{2})(\d{2})$/, '$1:$2')

async function search(fetch, page) {
  const params = new URLSearchParams({ apiKey: 'SEDIA', text: '*', pageSize: String(pageSize), pageNumber: String(page) })
  const form = new FormData()
  const query = { bool: { must: [
    { terms: { type: ['1', '2', '8'] } },
    { terms: { status: ['31094501', '31094502'] } },
    { terms: { frameworkProgramme: [programme] } },
  ] } }
  form.append('query', new Blob([JSON.stringify(query)], { type: 'application/json' }), 'query.json')
  form.append('languages', new Blob(['["en"]'], { type: 'application/json' }), 'languages.json')
  const response = await fetch(endpoint + '?' + params, { method: 'POST', body: form, signal: AbortSignal.timeout(22_000) })
  if (!response.ok) throw new Error(`A API europeia respondeu com HTTP ${response.status}.`)
  const payload = await response.json()
  if (!Array.isArray(payload.results)) throw new Error('Formato de tópicos não reconhecido.')
  return payload
}

export default { id: 'horizon', name: 'Horizon Europe', url, coverage: 'Tópicos do programa Horizon Europe com abertura prevista ou vigente. Até 10 páginas.', async collect({ fetch }) {
  const first = await search(fetch, 1)
  const rows = first.results
  const last = Math.min(10, Math.ceil(first.totalResults / pageSize))
  for (let page = 2; page <= last; page += 3) {
    const group = await Promise.all(Array.from({ length: Math.min(3, last - page + 1) }, (_, index) => search(fetch, page + index)))
    for (const reply of group) {
      if (!reply.results.length) throw new Error('Uma página esperada do Horizon não foi entregue.')
      rows.push(...reply.results)
    }
  }
  return result(rows.map(row => {
    const meta = row.metadata || {}
    const deadlines = (meta.deadlineDate || []).map(iso).sort()
    const deadline = deadlines.find(date => date.slice(0, 10) >= today()) || deadlines.at(-1)
    const opening = iso(meta.startDate?.[0])
    const open = meta.status?.[0] === '31094502' && (!deadline || withinWindow(deadline, opening))
    return { id: row.url, code: meta.identifier?.[0], title: clean(load(row.summary || meta.callTitle?.[0] || meta.title?.[0] || '').text()),
      url: link(row.url, url), deadline, opening, submissionsOpen: open,
      participation: { timeline: deadlines.map(end => ({ type: 'submission', label: 'Submissão', start: opening, end })) },
      statusLabel: open ? 'Aberto' : meta.status?.[0] === '31094501' ? 'A abrir' : 'Consulte o tópico',
      details: { Programa: 'Horizon Europe', Abertura: opening.slice(0, 10), Situação: meta.deadlineModel?.[0] },
    }
  }), { allowEmpty: true })
} }
