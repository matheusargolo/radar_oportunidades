import { data, link, result, withinWindow } from './shared.js'
const url = 'https://www.fomentabr.org/editais'
const values = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
export default { id: 'fomenta', name: 'FomentaBR', url, async collect({ fetch }) {
  const rows = await data(fetch, new URL('/api/calls', url))
  return result(rows.map(row => {
    const deadline = row.submission_deadline ?? ''
    const amount = row.max_funding_value || row.total_funding_value
    const closed = ['expired', 'cancelled', 'closed'].includes(row.status)
    return { id: String(row.id), title: row.title, url: link(row.source_url, url) || new URL('/call/' + row.id, url).href,
      deadline, objective: row.description_summary, submissionsOpen: !closed && withinWindow(deadline),
      details: { Agência: row.agency?.name, Financiamento: amount ? `${row.currency || 'BRL'} ${values.format(amount)}` : undefined,
        Público: row.eligible_entities?.join(', '),
      },
    }
  }))
} }
