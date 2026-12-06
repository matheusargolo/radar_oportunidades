import { clean, dates, today } from './shared.js'
import { acceptsProposal } from '../opportunities.js'

const months = [
  ['janeiro', 'january'], ['fevereiro', 'february'], ['março', 'march'], ['abril', 'april'],
  ['maio', 'may'], ['junho', 'june'], ['julho', 'july'], ['agosto', 'august'],
  ['setembro', 'september'], ['outubro', 'october'], ['novembro', 'november'], ['dezembro', 'december'],
]
const names = months.flat().join('|')
const writtenDate = new RegExp(`\\b(?:(\\d{1,2})(?: de)? (${names})(?: de)? |(${names}) (\\d{1,2}),? )(\\d{4})\\b`, 'gi')

export function fundingDates(text) {
  const normalized = clean(text).replace(writtenDate, (_, day, month, englishMonth, englishDay, year) => {
    const number = months.findIndex(values => values.includes((month || englishMonth).toLowerCase())) + 1
    return `${day || englishDay}/${number}/${year}`
  })
  return dates(normalized)
}

export function submissionFields({ deadline = '', start = '', open = false, closed = false, continuous = false } = {}) {
  const future = Boolean(start && start.slice(0, 10) > today())
  const expired = Boolean(deadline && !acceptsProposal({ deadline, submissionsOpen: true }))
  return {
    deadline,
    ...(start && { opening: start }),
    submissionsOpen: !closed && open && !future && !expired,
    statusLabel: closed || expired ? 'Inscrições encerradas'
      : future ? 'A abrir' : open ? (continuous ? 'Fluxo contínuo' : 'Inscrições abertas') : 'Consulte o edital',
  }
}

export function paragraphText($, nodes) {
  return nodes.toArray().map(node => clean($(node).text())).filter(Boolean)
}
