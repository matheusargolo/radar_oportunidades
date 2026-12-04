import { clean, directLinks, page, result } from './shared.js'

const url = 'https://www.gov.br/capes/pt-br/assuntos/editais-e-resultados-capes'
export default { id: 'capes', name: 'CAPES', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result($('#page-document h2').toArray().flatMap(heading => {
    const section = clean($(heading).text())
    if (!/editais abertos|editais encerrados|resultados/i.test(section) || section === 'Editais e resultados CAPES') return []
    return directLinks($, $(heading).nextUntil('h2').find('li a').add($(heading).next('ul').find('li a')), base, /./, (_a, title) => ({
      submissionsOpen: /abertos/i.test(section), statusLabel: section,
      code: title.match(/\d{1,3}\/\d{4}/)?.[0], details: { Seção: section },
    }))
  }), { disambiguateCodes: true })
} }
