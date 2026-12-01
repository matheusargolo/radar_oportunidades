import { clean, dates, link, page, result, withinWindow } from './shared.js'

const url = 'https://ipea.gov.br/portal/bolsas-de-pesquisa'
export default { id: 'ipea', name: 'Ipea', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result($('.search-resultsbolsas > li').toArray().map(el => {
    const row = $(el)
    const anchor = row.find('h4 a').first()
    const lines = row.find('p').toArray().map(p => clean($(p).text()))
    const field = prefix => lines.find(line => line.startsWith(prefix))?.slice(prefix.length).trim()
    const range = dates(field('Prazo de inscrição:'))
    const deadline = range.at(-1)
    const status = field('Situação:') ?? ''
    return { title: clean(anchor.text()), url: link(anchor.attr('href'), base),
      objective: field('OBJETO:'), deadline, statusLabel: deadline && !withinWindow(deadline) ? 'Inscrições encerradas' : status,
      submissionsOpen: /^aberta$/i.test(status) && withinWindow(deadline, range[0]),
      details: { Programa: field('Programa:'), Ano: field('Ano:') },
    }
  }))
} }
