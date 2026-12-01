import { clean, deadlineOf, link, page, result } from './shared.js'

const url = 'https://mover.fundep.ufmg.br/chamadas-publicas/'
export default { id: 'fundep', name: 'FUNDEP – MOVER', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  const active = new Map($('.mpc-abertas .mpc-card').toArray().map(element => {
    const card = $(element)
    return [link(card.find('h3 a').attr('href'), base), deadlineOf(card.find('p').toArray().map(p => clean($(p).text())).find(line => /prazo/i.test(line)))]
  }))
  return result($('.mpc-item__link').toArray().map(element => {
    const card = $(element)
    const href = link(card.attr('href'), base)
    const meta = card.find('.mpc-item__meta span').toArray().map(el => clean($(el).text()))
    const statusLabel = clean(card.find('[class*="status"],[class*="badge"],[class*="pill"]').last().text()) || clean(card.text()).match(/Em avaliação|Encerrada|Aberta|Suspensa/i)?.[0]
    return { title: clean(card.find('.mpc-item__titulo').clone().find('.mpc-sr').remove().end().text()), url: href,
      deadline: active.get(href), statusLabel, submissionsOpen: active.has(href) || /^aberta$/i.test(statusLabel),
      details: { Linha: meta[0], Tipo: meta[1], Ano: meta[2] },
    }
  }))
} }
