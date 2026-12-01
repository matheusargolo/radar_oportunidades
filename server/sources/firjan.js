import { clean, deadlineOf, directLinks, link, page, result, withinWindow } from './shared.js'
const url = 'https://firjan.com.br/firjan/empresas/competitividade-empresarial/captacao-de-recursos-para-projetos/radar-de-recursos/'
const bulletins = new URL('../boletim-e-noticias/', url).href
export default { id: 'firjan', name: 'Firjan – Radar de Recursos', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  const entries = $('h4').toArray().flatMap(node => {
    const heading = $(node)
    const copy = heading.nextUntil('h4')
    const href = link(copy.find('a').add(copy.filter('a')).filter((_, a) => /saiba mais|edital/i.test($(a).text())).first().attr('href'), base)
    if (!href) return []
    const line = copy.find('p').add(copy.filter('p')).toArray().map(el => clean($(el).text())).find(text => /prazo|submiss/i.test(text))
    const deadline = deadlineOf(line)
    return [{ title: clean(heading.text()), url: href, deadline, submissionsOpen: withinWindow(deadline), details: { Indicação: line } }]
  })
  if (entries.length) return result(entries)
  const archive = await page(fetch, bulletins)
  return result(directLinks(archive.$, archive.$('a[href]'), archive.url, /boletim radar de recursos.*edição/i, () => ({ statusLabel: 'Boletim', details: { Origem: 'Consulte os editais no boletim' } })))
} }
