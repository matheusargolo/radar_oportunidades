import { clean, dates, link, page, result, withinWindow } from './shared.js'

const url = 'https://www.faperj.br/?id=28.5.7'
export function readFaperj({ $, url }) {
  const content = $('.tamanho-fonte').first().clone()
  const entries = []
  const codePattern = /^Edital\s+FAPERJ\s+N[.°ºo\s]*(\d{1,3}\/\d{4})/i
  content.find('s, strike, del, [style*="line-through"]').remove()
  content.find('br').replaceWith('\n')
  content.find('p,li').prepend('\n').append('\n')
  content.find('a').each((_, element) => {
    const a = $(element)
    const title = clean(a.text())
    const code = title.match(codePattern)?.[1]
    const href = link(a.attr('href'), url)
    if (code && href) {
      entries.push({ title, code, url: href, timeline: [] })
      a.before(`\nRADAR-EDITAL-${entries.length - 1}\n`)
    }
  })
  let current
  for (const line of content.text().split('\n').map(clean).filter(Boolean)) {
    const marker = line.match(/^RADAR-EDITAL-(\d+)$/)
    if (marker) current = entries[Number(marker[1])]
    else if (current && /^(?:submiss|prazo para submiss|divulga|resultad|publica|lanç|interpos)/i.test(line)) {
      current.timeline.push(line)
    }
  }
  return entries.map(entry => {
    const windows = entry.timeline.filter(line => /^(?:submiss|prazo para submiss)/i.test(line)).map(dates).filter(list => list.length)
    const upcoming = windows.find(list => withinWindow(list.at(-1), list.length > 1 ? list[0] : ''))
    const selected = upcoming ?? windows.at(-1) ?? []
    return { ...entry, deadline: selected.at(-1), submissionsOpen: !!upcoming, details: { Cronograma: entry.timeline.slice(0, 8) } }
  })
}

export default { id: 'faperj', name: 'FAPERJ', url, async collect({ fetch }) {
  const current = await page(fetch, url)
  const archive = link(current.$('a').filter((_, a) => /lista de editais.*2025/i.test(clean(current.$(a).text()))).first().attr('href'), current.url)
  const entries = readFaperj(current)
  if (archive) entries.push(...readFaperj(await page(fetch, archive)))
  return result(entries)
} }
