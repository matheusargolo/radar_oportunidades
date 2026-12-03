import { clean, dates, page } from './shared.js'

function officialAddress(url) {
  if (!URL.canParse(url)) return false
  const address = new URL(url)
  return address.origin === 'https://fapemig.br' &&
    /^\/oportunidades\/chamadas-e-editais\/[a-z0-9-]+-hubmg-gov(?:-[a-z0-9-]+)?\/?$/i.test(address.pathname)
}

export function readFapemigSchedule($, url) {
  if (!officialAddress(url)) return null
  const steps = [
    { id: 'proposal', type: 'submission', label: 'Proposta prévia ao órgão demandante', heading: /envio da proposta ao órgão demandante/i },
    { id: 'interest', type: 'organization', label: 'Manifestação de interesse do órgão', heading: /resposta do órgão demandante/i, requires: ['proposal'] },
    { id: 'submission', type: 'submission', label: 'Submissão completa na FAPEMIG', heading: /submissão na fapemig/i, requires: ['interest'] },
  ]
  const timeline = steps.map(({ heading, ...step }) => {
    const label = $('h3').filter((_, element) => heading.test(clean($(element).text()))).first()
    const paragraph = label.nextUntil('h1,h2,h3').text() || label.parent().find('p').text()
    const [end] = dates(paragraph)
    return { ...step, end, original: clean(paragraph) }
  })
  return timeline.every(step => step.end) ? { officialUrl: url, timeline } : null
}

export async function addFapemigSchedules(entries, fetch) {
  const urls = [...new Set(entries.map(entry => entry.url).filter(officialAddress))].slice(0, 3)
  const schedules = await Promise.allSettled(urls.map(async url => {
    const doc = await page(fetch, url, { timeout: 5000, redirect: 'error' })
    return [url, readFapemigSchedule(doc.$, doc.url)]
  }))
  const found = new Map(schedules.filter(result => result.status === 'fulfilled').map(result => result.value))
  return entries.map(entry => found.get(entry.url) ? { ...entry, participation: found.get(entry.url) } : entry)
}
