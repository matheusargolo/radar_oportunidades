import { clean, directLinks, page, result } from './shared.js'
const url = 'https://www.cyted.org/'
export default { id: 'cyted', name: 'CYTED', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result(directLinks($, $('a[href*="idnoticia"], a[href*="idm=229"]'), base, /convocatoria|tem[aá]ticas/i, (a, title) => ({
    statusLabel: 'Convocatória', details: { Edição: title.match(/\b20\d{2}\b/)?.[0], Programa: 'Cooperação ibero-americana' },
  })))
} }
