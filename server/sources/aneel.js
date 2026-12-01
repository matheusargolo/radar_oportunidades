import { clean, link, page, result } from './shared.js'
const url = 'https://www.gov.br/aneel/pt-br/assuntos/programa-de-pesquisa-desenvolvimento-e-inovacao/chamadas-de-projetos-de-pdi-estrategicos'
export default { id: 'aneel', name: 'ANEEL – PD&I', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result($('#page-document li').toArray().flatMap(node => {
    const el = $(node)
    const title = clean(el.text())
    const code = title.match(/^chamada\s+n[.º°o\s]*(\d+\/\d{4})/i)?.[1]
    return code ? [{ code, title, url: link(el.find('a').first().attr('href'), base) || base,
      statusLabel: 'Chamada estratégica', details: { Processo: title.match(/\d{5}\.\d{6}\/\d{4}-\d{2}/)?.[0] },
    }] : []
  }))
} }
