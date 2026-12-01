import { clean, deadlineOf, directLinks, page, result, withinWindow } from './shared.js'

const url = 'https://fapesp.br/chamadas-html'
export default { id: 'fapesp', name: 'FAPESP', url, async collect({ fetch }) {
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
