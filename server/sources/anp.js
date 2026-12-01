import { directLinks, page, result } from './shared.js'
const url = 'https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/dados-abertos-pesquisa-e-desenvolvimento-e-inovacao-pd-i'
export default { id: 'anp', name: 'ANP – Dados de PD&I', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result(directLinks($, $('#parent-fieldname-text a[href]'), base, /./, (a, title, href) => ({
    statusLabel: 'Dados e documentação', details: { Formato: href.match(/\.(csv|xlsx|ods|pdf|zip)(?:[/?#]|$)/i)?.[1]?.toUpperCase() || 'Página da ANP' },
  })))
} }
