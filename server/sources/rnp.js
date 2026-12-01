import { clean, directLinks, page, result } from './shared.js'

const url = 'https://www.rnp.br/chamadas/chamadas-publicas/'
export default { id: 'rnp', name: 'RNP', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result(directLinks($, $('article .entry-title a'), base, /./, a => {
    const article = a.closest('article')
    const archive = /et_pb_blog_item_1_/.test(article.attr('class') || '')
    return { objective: clean(article.find('.post-content-inner').text()), statusLabel: archive ? 'Edital anterior' : 'Em destaque',
      details: { Seção: archive ? 'Editais anteriores' : 'Chamadas em destaque' } }
  }))
} }
