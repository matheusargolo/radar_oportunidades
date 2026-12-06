import { fundingDates, paragraphText, submissionFields } from './funding-fields.js'
import { clean, documentLinks, page, result } from './shared.js'

const url = 'https://www.isocfoundation.org/grant-programme/research-grant-programme/'

export default { id: 'isoc', name: 'Internet Society Foundation', url, async collect({ fetch }) {
  const { $, url: address } = await page(fetch, url)
  const meta = $('.cpt-meta-col')
  const status = clean(meta.find('a[href*="/application-status/"]').text())
  const term = meta.find('strong').filter((_, node) => /grant deadline/i.test(clean($(node).text()))).parent().next('p')
  const deadline = fundingDates(term.text()).at(-1)
  const content = $('.fl-module-fl-post-content').first()
  const eligibility = meta.find('strong').filter((_, node) => /^open to/i.test(clean($(node).text()))).parent().next('ul')
  const grants = paragraphText($, content.find('li')).filter(line => /apply for funding up to/i.test(line))
  if (!status || !deadline) throw new Error('Prazo ou situação do programa de pesquisa não localizado.')
  const title = clean($('h1.fl-heading').first().text())
  return result([{ id: 'research-' + deadline.slice(0, 4), code: deadline.slice(0, 4), title,
    url: address, objective: clean(content.find('p.wp-block-paragraph').first().text()),
    ...submissionFields({ deadline, open: /^(?:applications )?open$/i.test(status), closed: /closed/i.test(status) }),
    details: { Financiamento: grants.join('\n'), Público: paragraphText($, eligibility.find('li')).join('\n') },
    links: documentLinks($, meta.find('a[href*="fluxx.io"]'), address) }])
} }
