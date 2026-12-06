import { fundingDates, paragraphText, submissionFields } from './funding-fields.js'
import { clean, directLinks, documentLinks, page, result } from './shared.js'

const url = 'https://serrapilheira.org/todas-as-chamadas/'

export default { id: 'serrapilheira', name: 'Serrapilheira', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  const list = $('.vc_gitem-post-data-source-post_title a[href]')
  if (!list.length) throw new Error('Índice de chamadas do Serrapilheira ausente.')
  const calls = directLinks($, list, base, /chamada (?:colaborativa|.*pesquisa|.*jovens cientistas|.*projetos|.*\| ciência)/i)
    .filter(item => new URL(item.url).origin === new URL(url).origin && new URL(item.url).pathname.startsWith('/ano/'))
  const entries = []
  for (let offset = 0; offset < calls.length; offset += 5) {
    entries.push(...await Promise.all(calls.slice(offset, offset + 5).map(async call => {
      const doc = await page(fetch, call.url)
      const body = doc.$('.sections_group .vc_section')
      if (!body.length) throw new Error('Edital do Serrapilheira sem conteúdo.')
      const paragraphs = paragraphText(doc.$, body.find('p'))
      const stage = paragraphs.find(line => /^(?:prazo final para envio de propostas|inscrições de )/i.test(line) && fundingDates(line).length)
      const preProposal = body.find('h4,h5').filter((_, node) => /prazo de submissão das pré-propostas/i.test(clean(doc.$(node).text()))).first().next('p')
      const submission = stage || clean(preProposal.text())
      const deadline = fundingDates(submission).at(-1)
      const opens = paragraphs.find(line => /início do prazo para envio|a ser aberto a partir/i.test(line) && fundingDates(line).length)
      const start = fundingDates(opens)[0] || (fundingDates(submission).length > 1 ? fundingDates(submission)[0] : '')
      const time = /às (\d{1,2})h(?:(\d{2}))?\b.*brasília/i.exec(submission)
      const close = deadline && time ? `${deadline}T${time[1].padStart(2, '0')}:${time[2] || '00'}:00-03:00` : deadline
      const objective = paragraphs.find(line => /financiamento de|objetivo (?:desta|da)|esta chamada/i.test(line)) || paragraphs[0]
      return { ...call, objective, ...submissionFields({ deadline: close, start, open: Boolean(deadline) }),
        details: { Submissão: submission },
        links: documentLinks(doc.$, body.find('a[href$=".pdf"], a[href*="serrapilheira.fluxx.io"]'), doc.url) }
    })))
  }
  return result(entries)
} }
