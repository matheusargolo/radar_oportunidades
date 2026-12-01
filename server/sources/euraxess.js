import { clean, directLinks, page, result } from './shared.js'
const url = 'https://euraxess.ec.europa.eu/worldwide/brazil/collaboration-opportunities'
const opportunities = 'https://euraxess.ec.europa.eu/worldwide/lac'
export default { id: 'euraxess', name: 'EURAXESS', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, opportunities)
  const links = $('.content-section a, .ecl-content-block a, main a[href*="/worldwide/lac/news/"]')
  return result(directLinks($, links, base, /call|collaboration opportunit|funding|horizon europe/i, (a, title) => ({
    statusLabel: 'Divulgação', details: { Origem: 'Confira o edital da instituição financiadora', Região: /brazil/i.test(title) ? 'Brasil' : 'América Latina e Caribe' },
  })))
} }
