import { clean, link, page, result } from './shared.js'

const url = 'https://softex.br/editais/'
export default {
  id: 'softex', name: 'Softex', url,
  async collect({ fetch }) {
    const { $, url: base } = await page(fetch, url)
    return result($('.acf-item-edital[data-post-id]').toArray().flatMap(node => {
      const card = $(node)
      const document = card.find('[data-ha-element-link]').first()
      const title = clean(document.find('.elementor-heading-title').text())
      const target = document.attr('data-ha-element-link')
      if (!title || !target) return []
      const href = link(JSON.parse(target).url, base)
      const type = /retifica/i.test(title) ? 'Retificação' : /resultado/i.test(title) ? 'Resultado' : 'Documento do edital'
      const published = clean(card.find('.data-publicacao-fase-edital').text())
      const code = card.text().match(/\b\d{1,4}\s*\/\s*20\d{2}\b/)?.[0]
      return [{ id: card.attr('data-post-id'), code, title, url: href, statusLabel: type, details: { Tipo: type, Publicação: published } }]
    }))
  },
}
