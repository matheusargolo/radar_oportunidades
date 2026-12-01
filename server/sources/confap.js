import { clean, link, page, result } from './shared.js'

const url = 'https://confap.org.br/pt/editais/'
export default { id: 'confap', name: 'CONFAP', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result($('.conteudo .box:has(h2)').toArray().map(element => {
    const card = $(element)
    const statusLabel = clean(card.find('> p').first().text())
    return { title: clean(card.find('h2').text()), url: link(card.find('a[href*="/editais/"]').first().attr('href'), base),
      statusLabel, submissionsOpen: /abert|recebendo/i.test(statusLabel), details: { Etapa: statusLabel },
    }
  }))
} }
