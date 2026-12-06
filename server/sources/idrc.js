import { paragraphText, submissionFields } from './funding-fields.js'
import { clean, documentLinks, link, page, result } from './shared.js'

const url = 'https://idrc-crdi.ca/en/funding'

export default { id: 'idrc', name: 'IDRC', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  const section = title => $('main h2').filter((_, node) => clean($(node).text()) === title)
    .closest('.paragraph').next('.paragraph--type--embed-views')
  const open = section('Open calls')
  const closed = section('Closed calls')
  if (!open.length || !closed.length || (!open.find('.views-row').length && !/no open calls at the moment/i.test(open.text()))) {
    throw new Error('Listas de financiamento do IDRC indisponíveis.')
  }
  const entries = []
  for (const [group, active] of [[open, true], [closed, false]]) {
    for (const node of group.find('.views-row').toArray()) {
      const row = $(node)
      const anchor = row.find('.views-field-title a')
      const deadline = row.find('.views-field-field-award-deadline time').attr('datetime') || ''
      const title = clean(anchor.text())
      if (/\bfellowship\b|\bscholarship\b/i.test(title) && !/proposals|institutions|consorti/i.test(title)) continue
      const address = link(anchor.attr('href'), base)
      const type = clean(row.find('.views-field-field-award-call-for .field-content').text())
      const status = submissionFields({ deadline, open: active, closed: !active })
      entries.push({ title, url: address, ...status, details: { Modalidade: type } })
    }
  }
  return result(entries, { allowEmpty: true })
}, async loadDetails({ item, fetch }) {
  const address = new URL(item.url)
  if (address.origin !== new URL(url).origin || !/^\/en\/funding\/[a-z0-9-]+\/?$/.test(address.pathname)) {
    throw new Error('Endereço da chamada do IDRC inválido.')
  }
  const doc = await page(fetch, address.href, { timeout: 8500, redirect: 'error' })
  const content = doc.$('main .field--name-field-body')
  const sections = content.find('h2,h3').toArray()
  const field = pattern => {
    const heading = sections.find(node => pattern.test(clean(doc.$(node).text())))
    return heading ? paragraphText(doc.$, doc.$(heading).nextUntil('h2,h3')).join('\n') : ''
  }
  return { objective: paragraphText(doc.$, content.find('p')).slice(0, 3).join('\n'),
    fields: { Público: field(/eligib|who can apply/i), Financiamento: field(/funding|award amount/i) },
    links: documentLinks(doc.$, content.find('a[href$=".pdf"], a[href*="smapply"]'), doc.url) }
} }
