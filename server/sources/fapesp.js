import { clean, deadlineOf, directLinks, documentLinks, link, page, result, withinWindow } from './shared.js'

const url = 'https://fapesp.br/chamadas-html'
async function loadDetails({ item, fetch }) {
  const target = new URL(item.url)
  const article = target.pathname.match(/^\/(\d+)(?:\/[\w-]+)?\/?$/)?.[1]
  const isArticle = address => address && ['fapesp.br', 'www.fapesp.br'].includes(address.hostname)
    && address.protocol === 'https:' && address.port === '' && address.pathname.split('/')[1] === article
  if (!article || !isArticle(target)) return null
  const options = { timeout: 6_000, redirect: 'error' }
  let { $, url: base } = await page(fetch, target.href, options)
  const refresh = $('meta[http-equiv="refresh"]').attr('content')?.match(/URL=['"]?([^'"]+)/i)?.[1]
  const next = refresh && link(refresh, base)
  if (next && isArticle(new URL(next))) ({ $, url: base } = await page(fetch, next, options))
  const content = $('main .page-body').first()
  if (!content.length) throw new Error('Detalhamento FAPESP não encontrado.')
  const paragraphs = content.find('p, li, h2, h3, h4, tr').toArray().map(node => {
    const cells = $(node).children('td, th').toArray().map(cell => clean($(cell).text())).filter(Boolean)
    return cells.length ? cells.join(' · ') : clean($(node).text())
  }).filter(Boolean)
  return { objective: paragraphs.join('\n\n') || clean(content.text()), links: documentLinks($, content.find('a[href]'), base) }
}

export default { id: 'fapesp', name: 'FAPESP', url, loadDetails, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  $('br').replaceWith('\n')
  return result(directLinks($, $('[id="DescProp"] h3 a'), base, /./, a => {
    const heading = a.parent().get(0)
    const parts = []
    for (let node = heading.next; node && node.name !== 'h3' && node.name !== 'hr'; node = node.next) {
      parts.push(node.type === 'text' ? node.data : $(node).text())
    }
    const lines = parts.join('').split('\n').map(clean).filter(Boolean)
    const deadlineLine = lines.find(line => /prazo|data.limite|submiss/i.test(line)) || ''
    const deadline = deadlineOf(deadlineLine)
    const continuous = /fluxo contínuo|qualquer tempo/i.test(deadlineLine)
    return { deadline, submissionsOpen: continuous || withinWindow(deadline), statusLabel: continuous ? 'Fluxo contínuo' : undefined,
      details: { Modalidade: lines.find(line => /^modalidade:/i.test(line))?.split(': ').slice(1).join(': '), Prazo: deadlineLine },
    }
  }))
} }
