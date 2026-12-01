import { directLinks, page, result } from './shared.js'
const url = 'https://cgi.br/editais/'
export default { id: 'cgi', name: 'CGI.br', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result(directLinks($, $('.lista-resolucoes a[href^="/editais/ver/"]'), base, /./, (a, title) => ({
    statusLabel: 'Edital publicado', details: { Ano: title.match(/\b20\d{2}\b/)?.[0], Área: /fapesp|pesquisa/i.test(title) ? 'Pesquisa e inovação' : 'Seleção' },
  })))
} }
