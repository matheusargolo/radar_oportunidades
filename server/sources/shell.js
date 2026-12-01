import { load } from 'cheerio'
import { clean, data, link, result } from './shared.js'
const url = 'https://www.shell.com.br/energia-e-inovacao/pesquisa-e-desenvolvimento.html'
export default { id: 'shell', name: 'Shell – P&D', url, async collect({ fetch }) {
  const tree = await data(fetch, url.replace(/\.html$/, '.model.json'))
  const nodes = [tree]
  const projects = []
  while (nodes.length) {
    const node = nodes.shift()
    nodes.push(...(node.children || []))
    if (node.organism !== 'PromoCard' || !node.model?.title) continue
    const href = link(node.model.links?.[0]?.value, url)
    if (href) projects.push({
      title: node.model.title, url: href, objective: clean(load(node.model.text || '').text()),
      statusLabel: 'Projeto publicado', details: { Categoria: 'Pesquisa e desenvolvimento' },
    })
  }
  return result(projects)
} }
