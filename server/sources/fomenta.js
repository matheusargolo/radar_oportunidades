import { data, link, result, withinWindow } from './shared.js'
import { addFapemigSchedules } from './fapemig-schedule.js'
const url = 'https://www.fomentabr.org/editais'
const values = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
export default { id: 'fomenta', name: 'FomentaBR', url, async collect({ fetch }) {
  const rows = await data(fetch, new URL('/api/calls', url))
  const entries = rows.map(row => {
    const deadline = row.submission_deadline ?? ''
    const amount = row.max_funding_value || row.total_funding_value
    const closed = ['expired', 'cancelled', 'closed'].includes(row.status)
    return { id: String(row.id), title: row.title, url: link(row.source_url, url) || new URL('/call/' + row.id, url).href,
      deadline, objective: row.description_summary, submissionsOpen: !closed && withinWindow(deadline),
      ...(closed && { statusLabel: row.status === 'cancelled' ? 'Cancelada' : 'Encerrada' }),
      funding: [['maximum', row.max_funding_value], ['total', row.total_funding_value]]
        .filter(([, amount]) => Number.isFinite(amount)).map(([type, amount]) => ({ type, amount, currency: row.currency || 'BRL' })),
      details: { Agência: row.agency?.name, Financiamento: amount ? `${row.currency || 'BRL'} ${values.format(amount)}` : undefined,
        Público: row.eligible_entities?.join(', '),
      },
    }
  })
  return result(await addFapemigSchedules(entries, fetch))
} }
