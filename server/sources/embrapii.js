import { clean, link, page, result } from './shared.js'

const url = 'https://embrapii.org.br/transparencia/#chamadas'
export default { id: 'embrapii', name: 'EMBRAPII', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result($('.single-chamada-publica').toArray().map(element => {
    const card = $(element)
    const title = clean(card.find('.title-single-chamada-publica').text())
    const type = /resultado/i.test(title) ? 'Resultado' : /interna/i.test(title) ? 'Chamada interna' : 'Chamada pública'
    return { title, url: link(card.find('a').attr('href'), base), code: title.match(/\d{1,3}\/\d{4}/)?.[0],
      statusLabel: type === 'Resultado' ? 'Resultado publicado' : 'Consulte os documentos', details: { Tipo: type },
    }
  }), { disambiguateCodes: true })
} }
