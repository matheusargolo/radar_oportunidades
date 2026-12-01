import { clean, data, link, result } from './shared.js'

const url = 'https://erasmus-plus.ec.europa.eu/funding-calls'
const endpoint = new URL('/eac-api/content', url)
const pageSize = 100
const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const statusLabels = {
  open: 'Inscrições abertas',
  closed: 'Inscrições encerradas',
  upcoming: 'A abrir',
  forthcoming: 'A abrir',
}

function officialDeadline(date, time) {
  const parts = clean(date).match(/^(\d{1,2}) ([a-z]+) (\d{4})$/i)
  if (!parts) return ''
  const [, day, name, year] = parts
  const month = months.indexOf(name.toLowerCase()) + 1
  if (!month) return ''
  const isoDate = `${year}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`
  const clock = clean(time).match(/^(\d{1,2}):(\d{2}) (CET|CEST)$/)
  return clock ? `${isoDate}T${clock[1].padStart(2, '0')}:${clock[2]}:00${clock[3] === 'CET' ? '+01:00' : '+02:00'}` : isoDate
}

async function fetchPage(fetch, offset) {
  const query = new URLSearchParams({ language: 'en', type: 'calls', sortonly: 'false', 'page[limit]': String(pageSize), 'page[offset]': String(offset) })
  const payload = await data(fetch, endpoint.href + '?' + query)
  if (!Array.isArray(payload?.data) || !Number.isInteger(payload.meta?.totalResults)) {
    throw new Error('Formato inesperado na lista do Erasmus+.')
  }
  return payload
}

export default {
  id: 'erasmus',
  name: 'Erasmus+',
  url,
  async collect({ fetch }) {
    const first = await fetchPage(fetch, 0)
    const count = first.meta.totalResults
    const calls = [...first.data]
    while (calls.length < count) {
      const next = await fetchPage(fetch, calls.length)
      if (!next.data.length || next.meta.totalResults !== count) throw new Error('A lista do Erasmus+ mudou durante a coleta.')
      calls.push(...next.data)
    }
    if (new Set(calls.map(call => call.nid)).size !== count || calls.some(call => !call.nid || !clean(call.title) || !link(call.url, url))) {
      throw new Error('O Erasmus+ retornou registros repetidos ou incompletos.')
    }
    return result(calls.map(call => {
      const status = clean(call.status).toLowerCase()
      const date = call.deadlineDate || call.aggregatedDeadlineDate
      const time = call.deadlineTime || call.aggregatedDeadlineTime
      return {
        id: String(call.nid), code: call.reference, title: call.title, url: link(call.url, url),
        deadline: officialDeadline(date, time),
        statusLabel: statusLabels[status] || 'Consulte a chamada',
        submissionsOpen: status === 'open',
        details: { Programa: 'Erasmus+', Abertura: call.openingDate, 'Horário oficial': [date, time].filter(Boolean).join(' · ') },
      }
    }), { allowEmpty: count === 0 })
  },
}
