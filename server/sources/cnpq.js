import { clean, dates, documentLinks, link, page, result, withinWindow } from './shared.js'

const url = 'https://www.gov.br/cnpq/pt-br/chamadas/abertas-para-submissao'
export default { id: 'cnpq', name: 'CNPq', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result($('#content-core .item').toArray().map(element => {
    const card = $(element)
    const anchor = card.find('h2 a.summary').first()
    const title = clean(anchor.text())
    const body = card.find('#parent-fieldname-text')
    const stage = body.find('p, tr, li').toArray().map(node => clean($(node).text())).find(line => /(?:prazo|data.?limite|at[eé]|per[ií]odo).{0,65}(?:submiss|inscri)|(?:submiss|inscri).{0,65}\d{1,2}\//i.test(line) && dates(line).length)
    const schedule = dates(stage)
    const deadline = schedule.at(-1)
    return {
      title, url: link(anchor.attr('href'), base), code: title.match(/\d{1,3}\/\d{4}/)?.[0],
      objective: body.find('p').toArray().map(node => clean($(node).text())).filter(Boolean).join('\n'),
      deadline, submissionsOpen: deadline ? withinWindow(deadline, schedule.length > 1 ? schedule[0] : '') : true,
      details: { Submissão: stage },
      links: documentLinks($, body.find('a[href]'), base),
    }
  }))
} }
