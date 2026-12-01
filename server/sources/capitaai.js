import { clean, deadlineOf, link, page, result, withinWindow } from './shared.js'

const url = 'https://capitaai.com.br/editais-abertos/tecnologia-e-inovacao-para-ict'
export default { id: 'capitaai', name: 'Capitaai', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result($('a[href^="/captacao/"]:has(h3)').toArray().map(element => {
    const card = $(element)
    const text = clean(card.text())
    const deadline = deadlineOf(text)
    return { title: clean(card.find('h3').text()), url: link(card.attr('href'), base), deadline, submissionsOpen: withinWindow(deadline),
      details: { Agência: clean(card.find('h3').next().text()), Valor: text.match(/R\$\s[\d.,]+\s?(?:mil|mi|bi|milhões)?/i)?.[0], Origem: 'Agregador. Confirme no edital oficial.' },
    }
  }))
} }
