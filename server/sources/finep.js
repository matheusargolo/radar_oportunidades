import { clean, deadlineOf, link, result, withinWindow } from './shared.js'
import { publicBrowser } from './browser.js'

const url = 'https://www.finep.gov.br/oportunidades/'
export default { id: 'finep', name: 'Finep', url, async collect() {
  const entries = await publicBrowser(url, async browser => {
    const headings = browser.locator('h2.card-title')
    await headings.first().waitFor()
    const rows = []
    for (let index = 0; index < 100; index++) {
      rows.push(...await headings.evaluateAll(nodes => nodes.map(heading => {
        const card = heading.closest('.card')
        const block = label => [...card.querySelectorAll('.bloco-data')].find(el => el.querySelector('strong')?.textContent.trim().startsWith(label))?.innerText
        return {
          title: heading.textContent,
          href: heading.closest('a')?.href || card.querySelector('a[href]')?.href,
          kind: card.querySelector('.bloco-logo-finep span[title]')?.title,
          audience: block('Público:'),
          body: card.innerText,
        }
      })))
      const next = browser.locator('.pagination li:last-child:not(.disabled) button')
      if (!await next.count()) break
      const before = await browser.locator('.pagination .active').first().innerText()
      await next.first().click()
      await browser.waitForFunction(value => document.querySelector('.pagination .active')?.textContent.trim() !== value.trim(), before, { timeout: 8_000 })
    }
    return rows
  })
  return result(entries.map(row => {
    const lines = row.body.split('\n').map(clean)
    const summary = lines.find(line => /^objetivo:/i.test(line))
    const subscription = lines.find(line => /(?:inscri|submiss|prazo)/i.test(line) && /abert|encerrad|\d{1,2}\//i.test(line))
    const deadline = deadlineOf(subscription)
    const href = link(row.href, url) || url
    return { id: row.title + ' ' + href, title: row.title, url: href, objective: summary, deadline,
      submissionsOpen: !/encerrad/i.test(subscription) && (/abert/i.test(subscription) || withinWindow(deadline)),
      statusLabel: /encerrad/i.test(subscription) ? 'Inscrições encerradas' : undefined,
      details: { Tipo: row.kind, Público: clean(row.audience).replace(/^Público:/i, '').trim(), Inscrição: subscription,
        Condição: lines.find(line => /^condição de financiamento:/i.test(line)),
      },
    }
  }))
} }
