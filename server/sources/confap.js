import { clean, dates, link, page, result, withinWindow } from './shared.js'

const url = 'https://confap.org.br/pt/editais/'
const months = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

function dateFromSchedule(line) {
  if (dates(line).length) return dates(line)[0]
  const match = line?.match(/\b(\d{1,2})\s+de\s+(\p{L}+)\s+de\s+(20\d{2})/iu)
  if (!match) return ''
  const [, day, month, year] = match
  const number = months.indexOf(month.toLowerCase()) + 1
  return number ? dates(`${day}/${number}/${year}`)[0] || '' : ''
}

export default {
  id: 'confap', name: 'CONFAP', url,
  async collect({ fetch }) {
    const { $, url: base } = await page(fetch, url)
    const entries = $('.conteudo .box:has(h2)').toArray().flatMap(element => {
      const card = $(element)
      const statusLabel = clean(card.find('> p').first().text())
      const title = clean(card.find('h2').text())
      const href = link(card.find('a[href*="/editais/"]').first().attr('href'), base)
      return title && href ? [{ title, url: href, statusLabel, details: { Etapa: statusLabel } }] : []
    })
    for (const entry of entries.filter(item => /em andamento|abert|recebendo/i.test(item.statusLabel))) {
      const { $: detail } = await page(fetch, entry.url)
      const lines = detail('.conteudo p, .conteudo li, .conteudo tr').toArray()
        .map(node => clean(detail(node).text()))
        .filter(line => /(?:submiss|inscri)/i.test(line) && /prazo|limite|encerramento|até/i.test(line))
      const firstStage = lines.find(line => /pré.proposta|1[ªa] fase/i.test(line) && dateFromSchedule(line))
      const phase = firstStage ?? lines.find(line => !/propostas completas|2[ªa] fase/i.test(line) && dateFromSchedule(line))
      entry.deadline = dateFromSchedule(phase)
      entry.submissionsOpen = entry.deadline ? withinWindow(entry.deadline) : /abert|recebendo/i.test(entry.statusLabel)
      entry.details.Submissão = phase
    }
    return result(entries)
  },
}
