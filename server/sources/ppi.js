import { directLinks, page, result } from './shared.js'
const url = 'https://ppi.softex.br/'
export default { id: 'ppi', name: 'PPI Softex', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result(directLinks($, $('a[href$="/empresa/"], a[href$="/projetos/"]'), base, /empresa|projetos/i, (a) => ({
    statusLabel: a.attr('href').includes('/empresa/') ? 'Canal de aporte' : 'Portfólio',
    details: { Programa: 'Programa Prioritário de Informática' },
  })))
} }
