import { clean, documentLinks, link, page, result } from './shared.js'
const url = 'https://posgraduacao.ufrj.br/editais/'
export default { id: 'ufrj', name: 'UFRJ – PR2', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result($('.wp-block-pb-accordion-item').toArray().map(node => {
    const section = $(node)
    const title = clean(section.find('.c-accordion__title').first().text())
    const document = section.find('.c-accordion__content a').filter((_, a) => /edital/i.test($(a).parent().text())).first()
    const headingId = section.find('.c-accordion__title').first().attr('id')
    return { title, url: link(document.attr('href'), base) || new URL('#' + headingId, base).href,
      objective: section.find('.c-accordion__content p').toArray().map(node => clean($(node).text())).filter(Boolean).join('\n'),
      statusLabel: 'Edital institucional',
      links: documentLinks($, section.find('.c-accordion__content a[href]'), base),
    }
  }))
} }
