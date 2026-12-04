import { clean, deadlineOf, documentLinks, link, page, result, withinWindow } from './shared.js'
import { publicBrowser } from './browser.js'

const url = 'https://www.finep.gov.br/oportunidades/'
export function readFinepDetails({ $, url }) {
  const content = $('#main-content .header-interna').first().closest('.row')
  if (!content.length) throw new Error('Detalhamento Finep não encontrado.')
  const description = content.find('.component-html').first()
  const paragraphs = description.find('p, li').toArray().map(node => clean($(node).text())).filter(Boolean)
  const fields = Object.fromEntries(content.find('li:has(.dado-map)').toArray().flatMap(node => {
    const block = $(node)
    const value = block.children('.dado-map').not('.tema-id, .fonte-id')
    const label = clean(block.children('span').first().text()).replace(/:$/, '')
    const text = clean(value.text())
    return label && text ? [[label, text]] : []
  }))
  return {
    objective: paragraphs.join('\n\n') || clean(description.text()),
    fields,
    links: documentLinks($, description.find('a[href]').add($('#documentos-chamada-wrapper a[href]')), url),
  }
}

let documentBrowsers = 0

async function readFinepDocuments(target) {
  if (documentBrowsers >= 3) return []
  documentBrowsers++
  try {
    const uploads = await publicBrowser(target, async browser => {
      const links = browser.locator('#documentos-chamada-wrapper td.downloads a[href]')
      await links.first().waitFor({ timeout: 5_000 })
      return links.evaluateAll(nodes => nodes.map(anchor => {
        const [, name] = anchor.closest('tr').cells
        return { name: name.innerText, url: anchor.href }
      }))
    }, { timeout: 7_000 })
    return uploads.flatMap(upload => {
      const url = link(upload.url, target)
      const name = clean(upload.name)
      if (!url || !name) return []
      const extension = new URL(url).pathname.split('/').at(-2)?.match(/\.([a-z0-9]+)$/i)?.[1]
      return [{ label: extension ? name + ' (' + extension.toUpperCase() + ')' : name, url }]
    })
  } catch {
    return []
  } finally {
    documentBrowsers--
  }
}

async function loadDetails({ item, fetch }) {
  const target = new URL(item.url)
  if (target.origin !== new URL(url).origin || !/^\/e\/chamada-publica\/\d+\/\d+\/?$/.test(target.pathname)) return null
  const document = await page(fetch, target.href, { timeout: 6_000, redirect: 'error' })
  const details = readFinepDetails(document)
  if (!document.$('#documentos-chamada-wrapper').length) return details
  const uploads = await readFinepDocuments(target.href)
  return { ...details, links: [...details.links, ...uploads] }
}

export default { id: 'finep', name: 'Finep', url, loadDetails, async collect() {
  const entries = await publicBrowser(url, async browser => {
    const headings = browser.locator('h2.card-title')
    await headings.first().waitFor()
    const rows = []
    for (let index = 0; index < 100; index++) {
      rows.push(...await headings.evaluateAll(nodes => nodes.map(heading => {
        const card = heading.closest('.card')
        const blocks = Object.fromEntries([...card.querySelectorAll('.bloco-data')].flatMap(element => {
          const label = element.querySelector('strong')?.textContent.trim()
          const value = label && element.innerText.trim().slice(label.length).trim()
          return value ? [[label.replace(/:$/, ''), value]] : []
        }))
        return {
          title: heading.textContent,
          href: heading.closest('a')?.href || card.querySelector('a[href]')?.href,
          kind: card.querySelector('.bloco-logo-finep span[title]')?.title,
          blocks,
          body: card.innerText,
        }
      })))
      const next = browser.locator('.pagination li:last-child:not(.disabled) button')
      if (!await next.count()) break
      const before = await browser.locator('.pagination .active').first().innerText()
      await next.first().press('Enter')
      await browser.waitForFunction(value => document.querySelector('.pagination .active')?.textContent.trim() !== value.trim(), before, { timeout: 8_000 })
    }
    return rows
  })
  return result(entries.map(row => {
    const lines = row.body.split('\n').map(clean)
    const fields = Object.fromEntries(Object.entries(row.blocks).map(([key, value]) => [key, clean(value)]))
    const { Objetivo: summary, Prazo, Situação, ...metadata } = fields
    const subscription = lines.find(line => /^(?:inscri|submiss|prazo)/i.test(line) && /abert|encerrad|\d{1,2}\//i.test(line))
    const deadline = deadlineOf(Prazo || subscription)
    const href = link(row.href, url) || url
    const closed = /encerrad/i.test(Situação || subscription)
    return { id: row.title + ' ' + href, title: row.title, url: href, objective: summary, deadline,
      submissionsOpen: !closed && (deadline ? withinWindow(deadline) : /abert/i.test(Situação || subscription)),
      statusLabel: closed ? 'Inscrições encerradas' : undefined,
      details: { Tipo: row.kind, ...metadata, Prazo, Situação, Inscrição: subscription },
    }
  }))
} }
