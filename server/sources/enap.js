import { clean, deadlineOf, link, page, result, withinWindow } from './shared.js'

const url = 'https://desafios.enap.gov.br/desafios/'
export default { id: 'enap', name: 'ENAP – Desafios', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  return result($('a[href*="/desafios/"]:has(.card-titulo)').toArray().map(element => {
    const card = $(element)
    const text = card.find('li').toArray().map(node => clean($(node).text())).find(value => /inscri/i.test(value))
    const deadline = deadlineOf(text)
    const closed = /encerrad/i.test(text)
    const open = !closed && withinWindow(deadline)
    const title = clean(card.find('.card-titulo').first().text())
    const organizers = card.find('p').toArray().map(node => clean($(node).text())).filter(value => value && value !== title)
    return { title, url: link(card.attr('href'), base), deadline, submissionsOpen: open,
      statusLabel: closed ? 'Inscrições encerradas' : undefined,
      details: { Organização: organizers.at(-1), Inscrição: text },
    }
  }))
} }
