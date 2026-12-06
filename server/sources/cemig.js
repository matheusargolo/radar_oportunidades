import { fundingDates, paragraphText, submissionFields } from './funding-fields.js'
import { directLinks, documentLinks, page, result } from './shared.js'

const url = 'https://www.cemig.com.br/?s=Inova+Cemig+Tec'

export default { id: 'cemig', name: 'Cemig – PD&I', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  const notices = directLinks($, $('article a:has(h3), article h2 a, article h3 a'), base,
    /(?:inscriç|chamada|edital|abre|lança|prorrog).+inova cemig tec|inova cemig tec.+(?:inscriç|chamada|edital)/i,
    anchor => ({ published: anchor.closest('article').find('time[datetime]').attr('datetime') || '' }))
    .filter(notice => new URL(notice.url).origin === new URL(url).origin)
  const entries = await Promise.all(notices.map(async notice => {
    const doc = await page(fetch, notice.url)
    const body = doc.$('.entry-content')
    const paragraphs = paragraphText(doc.$, body.find('p'))
    if (!paragraphs.length) throw new Error('Comunicado da Cemig sem conteúdo.')
    const submission = paragraphs.find(line => /(?:prazo|encerramento|até).{0,65}inscriç|inscriç.{0,65}(?:até|prazo|encerramento)/i.test(line)
      && fundingDates(line).length)
    const deadline = fundingDates(submission).at(-1)
    const code = notice.title.match(/ciclo\s+(\d+)/i)?.[1]
    const program = notice.title.match(/tec\s+(\d+(?:\.\d+)?)/i)?.[1]
    const links = documentLinks(doc.$, body.find('a[href*="/chamadas-publicas/"]'), doc.url)
    const budget = paragraphs.find(line => /investimento previsto/i.test(line))
    return { ...notice, id: code && program ? `tec-${program}-ciclo-${code}` : notice.url,
      code: code ? 'Ciclo ' + code : '', objective: paragraphs.slice(0, 3).join('\n'),
      ...submissionFields({ deadline, open: Boolean(deadline && /inscriç/i.test(notice.title)) }),
      details: { Agência: 'Cemig', Submissão: submission, Financiamento: budget },
      links: links.map(item => ({ ...item, label: 'Edital no portal Inova Cemig' })) }
  }))
  // O portal de inovação pode bloquear o servidor. O comunicado oficial mantém o prazo e o link do edital.
  const byId = new Map()
  for (const item of entries.sort((a, b) => b.published.localeCompare(a.published))) {
    const latest = byId.get(item.id)
    if (!latest || (!latest.deadline && item.deadline)) byId.set(item.id, item)
  }
  return result([...byId.values()])
} }
