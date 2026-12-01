import { clean, link, page, result } from './shared.js'
const url = 'https://softex.br/editais/'
export default { id: 'softex', name: 'Softex', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result($('.elementor-heading-title').toArray().flatMap(node => {
    const heading = $(node)
    const title = clean(heading.text())
    if (title.length < 14 || !/edital|convocat[oó]ria|chamada|resultado|retifica/i.test(title)) return []
    const card = heading.closest('.elementor-widget').parent()
    const document = card.find('a[href]').first()
    const href = link(document.attr('href'), base)
    if (!href) return []
    const type = /retifica/i.test(title) ? 'Retificação' : /resultado/i.test(title) ? 'Resultado' : 'Documento do edital'
    return [{ title, url: href, statusLabel: type, details: { Tipo: type } }]
  }))
} }
