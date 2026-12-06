import { fundingDates, submissionFields } from './funding-fields.js'
import { clean, link, page, result } from './shared.js'

const url = 'https://lacunafund.org/apply/'

export default { id: 'lacuna', name: 'Lacuna Fund', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  const links = $('main section a[href]').filter((_, node) => /(?:view|read|download).+(?:rfp|request for proposals)/i.test(clean($(node).text())))
  const entries = links.toArray().map(node => {
    const anchor = $(node)
    const section = anchor.closest('article, section')
    const title = clean(section.find('h2,h3').first().text())
    const objective = clean(section.find('.prose-body').first().text()) || clean(section.find('p').last().text())
    const deadline = fundingDates(objective).at(-1) || ''
    const notice = link(anchor.attr('href'), base)
    const year = deadline.slice(0, 4)
    return { title, objective, id: [title, year].join(' | '), url: base,
      ...submissionFields({ deadline, open: Boolean(deadline && /open opportunity/i.test(clean(section.text()))) }),
      details: { Público: /global south/i.test(objective) ? 'Equipes do Sul Global' : '' },
      links: notice ? [{ url: notice, label: 'RFP indicado pelo portal' }] : [] }
  })
  return result(entries, { allowEmpty: /no (?:active|open|current) (?:opportunities|calls|rfps)/i.test(clean($('main').text())) })
} }
