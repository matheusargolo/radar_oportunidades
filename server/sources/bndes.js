import { clean, link, page, result } from './shared.js'
const url = 'https://www.bndes.gov.br/wps/portal/site/home/transparencia/licitacoes-contratos/licitacoes/'
export default { id: 'bndes', name: 'BNDES – Inovação', url, async collect({ fetch }) {
  const index = await page(fetch, url)
  const target = index.$('a').filter((_, a) => /chamadas públicas para contratação de inovação/i.test(index.$(a).text())).first()
  const { $, url: base } = await page(fetch, link(target.attr('href'), index.url) || url)
  return result($('h3,h4').toArray().flatMap(node => {
    const heading = $(node)
    const title = clean(heading.text())
    if (!/^CPSI\b/i.test(title)) return []
    const copy = heading.nextUntil('h3,h4')
    return [{ title, id: title, url: link(copy.find('a').first().attr('href'), base) || base,
      code: title.match(/\d+\/\d{4}/)?.[0], objective: clean(copy.first().text()).slice(0, 430),
      statusLabel: 'Contratação de inovação', details: { Instrumento: 'CPSI' },
    }]
  }))
} }
