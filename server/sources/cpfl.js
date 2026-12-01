import { directLinks, page, result } from './shared.js'
const url = 'https://www2.grupocpfl.com.br/inovacao/chamada-publica-projetos-de-inovacao'
export default { id: 'cpfl', name: 'CPFL – PD&I', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result(directLinks($, $('.coh-accordion-title a[href^="#"]'), base, /chamada pública/i, (_a, title) => ({
    code: title.match(/\d+\s*\/\s*\d{4}/)?.[0], statusLabel: 'Consulte o cronograma',
    details: { Tema: title.match(/tema\s*[–:-]\s*(.*)/i)?.[1] },
  })))
} }
