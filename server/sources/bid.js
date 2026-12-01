import { clean, link, result } from './shared.js'
import { publicBrowser } from './browser.js'
const url = 'https://beo-procurement.iadb.org/en/home?language=en'
export default { id: 'bid', name: 'BID – Aquisições', url, async collect() {
  const rows = await publicBrowser(url, async browser => {
    const table = browser.locator('#tableHomeLogged .summary-process-table')
    await table.first().waitFor({ state: 'attached' })
    await browser.locator('#tableHomeLogged .loading-container').waitFor({ state: 'hidden', timeout: 22_000 })
    return table.locator('tbody tr').evaluateAll(elements => elements.map(row => ({
      cells: [...row.querySelectorAll('td')].map(cell => cell.innerText),
      href: [...row.querySelectorAll('a[href]')].find(a => !a.getAttribute('href').startsWith('#'))?.href,
    })))
  })
  const entries = rows.flatMap(({ cells, href }) => {
    const index = cells.findIndex(cell => /^B\d{5,}$/i.test(clean(cell)))
    if (index < 0) return []
    const rawDeadline = clean(cells[index + 2])
    const match = rawDeadline.match(/(\d{1,2})-([A-Za-z]{3})-(\d{4})/)
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
    const month = match && months.findIndex(name => name.toLowerCase() === match[2].toLowerCase()) + 1
    const deadline = month ? `${match[3]}-${String(month).padStart(2,'0')}-${match[1].padStart(2,'0')}` : ''
    return [{ code: clean(cells[index]), title: clean(cells[index + 1]), url: link(href, url) || url,
      deadline, submissionsOpen: true, statusLabel: 'Manifestação de interesse', details: { 'Fuso do prazo': 'Washington, DC', Prazo: rawDeadline },
    }]
  })
  return result(entries, { allowEmpty: rows.length === 0 })
} }
