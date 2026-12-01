import { clean, link, page, result } from './shared.js'
const url = 'https://www.portaldaindustria.com.br/canais/plataforma-inovacao-para-industria/'
export default { id: 'senai', name: 'SENAI/SESI', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result($('a.item[href*="/categoria/"]').toArray().map(node => {
    const a = $(node)
    const title = clean(a.text())
    return { id: title, title, url: link(a.attr('href'), base), statusLabel: /resultado/i.test(title) ? 'Resultado publicado' : 'Consulte a categoria',
      details: { Área: clean(a.find('strong').first().text()) },
    }
  }))
} }
