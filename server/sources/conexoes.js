import { clean, deadlineOf, link, result } from './shared.js'
import { publicBrowser } from './browser.js'
const url = 'https://conexoes-inovacao.petrobras.com.br/s/cooperacoes-tecnologicas?language=pt_BR'
export default { id: 'conexoes', name: 'Petrobras – Conexões', url, async collect() {
  const rows = await publicBrowser(url, async browser => {
    const table = browser.locator('tbody tr:has(a[data-recordid])')
    await table.first().waitFor()
    return table.evaluateAll(elements => elements.map(row => {
      const a = row.querySelector('a[data-recordid]')
      return { id: a.dataset.recordid, title: a.title || a.textContent, href: a.href,
        cells: [...row.querySelectorAll('td')].map(cell => cell.textContent),
      }
    }))
  })
  return result(rows.map(({ id, title, href, cells }) => ({
    id, title, url: link(href, url), statusLabel: clean(cells[2]), deadline: deadlineOf(cells[3]), objective: clean(cells[5]),
    submissionsOpen: /^abert/i.test(clean(cells[2])), details: { Trilha: clean(cells[1]), Idioma: clean(cells[4]) },
  })))
} }
