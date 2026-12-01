import { clean, deadlineOf, documentLinks, link, page, result, withinWindow } from './shared.js'

const url = 'https://desafios.enap.gov.br/desafios/'
async function loadDetails({ item, fetch }) {
  const target = new URL(item.url)
  if (target.origin !== new URL(url).origin || !/^\/desafios\/[\w-]+\/$/.test(target.pathname)) return null
  const { $ } = await page(fetch, target.href, { timeout: 6_000, redirect: 'error' })
  const content = $('.card-descricao:has(h2)').first()
  if (!content.length) throw new Error('Detalhamento ENAP não encontrado.')
  const sections = new Map()
  let heading = 'Descrição'
  for (const node of content.children('h2, h3, h4, p, ul, ol, table').toArray()) {
    const text = clean($(node).text())
    if (!text) continue
    if (/^h[2-4]$/.test(node.tagName)) {
      heading = text
    } else {
      const bullets = $(node).find('li, tr').toArray().map(line => clean($(line).text())).filter(Boolean)
      sections.set(heading, [...(sections.get(heading) ?? []), ...(bullets.length ? bullets : [text])])
    }
  }
  const fields = Object.fromEntries([...sections].map(([label, lines]) => [label, lines.join('\n\n')]))
  const { Descrição: objective, ...metadata } = fields
  return { objective, fields: metadata, links: documentLinks($, content.find('a[href]'), target.href) }
}

export default { id: 'enap', name: 'ENAP – Desafios', url, loadDetails, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result($('a[href*="/desafios/"]:has(.card-titulo)').toArray().map(element => {
    const card = $(element)
    const text = card.find('li').toArray().map(node => clean($(node).text())).find(value => /inscri/i.test(value))
    const deadline = deadlineOf(text)
    const closed = /encerrad/i.test(text)
    const open = !closed && withinWindow(deadline)
    const title = clean(card.find('.card-titulo').first().text())
    const organizers = card.find('p').toArray().map(node => clean($(node).text())).filter(value => value && value !== title)
    return { title, url: link(card.attr('href'), base), deadline, submissionsOpen: open,
      statusLabel: closed ? 'Inscrições encerradas' : undefined,
      details: { Organização: organizers.at(-1), Inscrição: text },
    }
  }))
} }
