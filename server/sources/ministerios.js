import { fundingDates, paragraphText, submissionFields } from './funding-fields.js'
import { clean, directLinks, documentLinks, link, page, result } from './shared.js'

const host = 'https://www.gov.br'
const funding = /R\$\s*\d|termo de fomento|subven[çc][ãa]o|apoio financ|financiament|recursos (?:financeiros|não reembolsáveis)|bolsa para produ[çc][ãa]o/i
const exclusion = /pareceristas?|elei[çc][ãa]o|est[áa]gio|concurso p[úu]blico|premia[çc][ãa]o|\bpr[êe]mio\b|resultado|errata|composi[çc][ãa]o (?:de|do|da) (?:conselho|comit[êe])/i
const proposalLine = /(?:prazo|per[íi]odo|at[ée]|encerramento).{0,65}(?:submiss|inscri|envio|apresenta[çc][ãa]o)|(?:submiss|inscri|envio (?:das?|de) propostas?|propostas? (?:podem|dever[ãa]o ser)).{0,65}(?:at[ée]|prazo|recebid)/i
const project = /projet|pesquisa|coopera[çc][ãa]o|programa|inova[çc][ãa]o|produ[çc][ãa]o|fomento/i

function submission(lines, { open = true, closed = false } = {}) {
  const statement = lines.find(line => /prorrog/i.test(line) && proposalLine.test(line) && fundingDates(line).length) ||
    lines.find(line => proposalLine.test(line) && fundingDates(line).length)
  const dates = fundingDates(statement)
  const deadline = dates.at(-1)
  const start = /(?:período|inscrições|submissão)\s+(?:de|entre)\s+\d/i.test(statement || '') && dates.length > 1 ? dates[0] : ''
  return { ...submissionFields({ deadline, start, open: open && Boolean(deadline), closed }),
    details: { Submissão: statement } }
}

function editorial($, content) {
  return paragraphText($, content.find('p, tr, li'))
}

async function loadNotices(entries, read, size = 5) {
  const output = []
  for (let offset = 0; offset < entries.length; offset += size) {
    output.push(...await Promise.all(entries.slice(offset, offset + size).map(read)))
  }
  return output.filter(Boolean)
}

function samePortal(address, prefix) {
  const target = new URL(address)
  return target.origin === host && target.pathname.startsWith(prefix)
}

const mincUrl = host + '/cultura/pt-br/assuntos/editais'
const minc = { id: 'minc', name: 'Ministério da Cultura', url: mincUrl, async collect({ fetch }) {
  const lists = await Promise.all(['inscricoes-abertas', 'inscricoes-encerradas'].map(entry => page(fetch, mincUrl + '/' + entry)))
  const notices = lists.flatMap(({ $, url: base }, index) => {
    const cards = $('#content .govbr-cards a.govbr-card-content')
    if (!cards.length && !/não há editais|nenhum edital/i.test($('#content').text())) throw new Error('Índice de editais do MinC ausente.')
    return directLinks($, cards, base, /edital|programa|seleção|termo/i, () => ({ closed: index === 1 }))
      .filter(call => !exclusion.test(call.title) && samePortal(call.url, '/cultura/pt-br/assuntos/editais/'))
  })
  const entries = await loadNotices(notices, async notice => {
    const doc = await page(fetch, notice.url)
    const content = doc.$('#content')
    const paragraphs = editorial(doc.$, content)
    const evidence = paragraphs.find(line => funding.test(line) && line.length > 24)
    if (!evidence || !project.test(notice.title + ' ' + evidence)) return null
    return { title: notice.title, url: notice.url, objective: paragraphs.find(line => project.test(line) && line.length > 100) || evidence,
      ...submission(paragraphs, notice),
      links: documentLinks(doc.$, content.find('a[href$=".pdf"], a[href*="in.gov.br/"]'), doc.url) }
  })
  return result(entries, { allowEmpty: true })
} }

const mmaUrl = host + '/mma/pt-br/acesso-a-informacao/participacao-social/3-5-editais-de-chamamento-publico/3-5-editais-de-chamamento-publico'
const mma = { id: 'mma', name: 'Ministério do Meio Ambiente', url: mmaUrl, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, mmaUrl)
  const index = $('#content .cover-richtext-tile')
  if (!index.length) throw new Error('Lista de chamamentos do MMA ausente.')
  const notices = directLinks($, index.find('a[href]'), base, /edita|chamada/i)
    .filter(call => !exclusion.test(call.title) && (samePortal(call.url, '/mma/pt-br/noticias/') || samePortal(call.url, '/mma/pt-br/assuntos/noticias/')))
  const entries = await loadNotices(notices, async notice => {
    const doc = await page(fetch, notice.url)
    const content = doc.$('#content-core')
    const paragraphs = editorial(doc.$, content)
    const evidence = paragraphs.find(line => funding.test(line))
    if (!evidence) return null
    const links = documentLinks(doc.$, content.find('a[href*="edital"], a[href*="transferegov"]'), doc.url)
    const availability = submission(paragraphs)
    return { ...notice, objective: paragraphs[0], ...availability, links,
      details: { ...availability.details, Financiamento: evidence } }
  })
  return result(entries, { allowEmpty: true })
} }

const mturUrl = host + '/turismo/pt-br/acesso-a-informacao/participacao-social/chamadas-publicas-e-selecoes'
const mtur = { id: 'mtur', name: 'Ministério do Turismo', url: mturUrl, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, mturUrl)
  const body = $('#page-document, #parent-fieldname-text').first()
  if (!body.length) throw new Error('Lista de seleções do Ministério do Turismo ausente.')
  return result(body.find('ul').toArray().flatMap(node => {
    const group = $(node)
    const anchor = group.children('li').children('a').filter((_, element) => /^edital/i.test(clean($(element).text()))).first()
    const heading = clean(group.prevAll('p,h2,h3').first().text())
    const title = clean(anchor.text()).replace(/^Edital\s+Edital\b/i, 'Edital')
    const objective = clean(group.prevAll('p,h2,h3').slice(0, 2).toArray().map(element => $(element).text()).join(' '))
    if (!title || exclusion.test(title) || !/diagn[óo]stic|estudos?|mapeamento|metodolog|cat[áa]logo|sistematiza|qualifica[çc][ãa]o t[ée]cnica|desenvolvimento de projetos/i.test(heading + ' ' + title) ||
        !/contrata[çc][ãa]o|consultoria|pessoa jur[íi]dica/i.test(objective + ' ' + title)) return []
    const address = link(anchor.attr('href'), base)
    if (!address) return []
    const lines = paragraphText($, group.children()).concat(heading)
    const availability = submission(lines)
    return [{ title: title.length > 16 ? title : heading, url: address, objective, code: title.match(/\d{1,5}[/-]\d{4}/)?.[0],
      ...availability, links: documentLinks($, group.find('a[href]'), base), details: { ...availability.details, Modalidade: 'Contratação por entregas' } }]
  }), { allowEmpty: true })
} }

const mdhcUrl = host + '/mdh/pt-br/navegue-por-temas/crianca-e-adolescente/publicacoes/editais'
const mdhc = { id: 'mdhc', name: 'Ministério dos Direitos Humanos', url: mdhcUrl, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, mdhcUrl)
  const content = $('#parent-fieldname-text')
  if (!content.length) throw new Error('Índice de editais do CONANDA ausente.')
  const records = documentLinks($, content.find('a[href]'), base)
  return result(content.find('p').toArray().flatMap(node => {
    const line = $(node)
    const anchor = line.find('a').first()
    const title = clean(anchor.text())
    const address = link(anchor.attr('href'), base)
    const code = title.match(/\d{1,3}\/\d{4}/)?.[0]
    const objective = clean(line.text())
    if (!address || !code || !/^edital/i.test(title) || exclusion.test(title) || !/projet|termo de fomento/i.test(objective)) return []
    const related = records.filter(doc => doc.url !== address && doc.label.includes(code))
    const availability = submission([objective], { closed: related.some(doc => /resultado definitivo|homologa[çc][ãa]o/i.test(doc.label)) })
    return [{ url: address, title: title.replace(/\s*-\s*$/, ''), code, objective,
      ...availability, links: related, details: { ...availability.details, Modalidade: 'Termo de fomento' } }]
  }), { disambiguateCodes: true, allowEmpty: true })
} }

const mteUrl = host + '/trabalho-e-emprego/pt-br/assuntos/economia-solidaria/editais-e-chamamentos-publicos'
const mte = { id: 'mte', name: 'Ministério do Trabalho – Economia Solidária', url: mteUrl, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, mteUrl)
  const body = $('#content .cover-richtext-tile')
  if (!body.length) throw new Error('Lista de editais da SENAES ausente.')
  return result(body.find('p.callout').toArray().flatMap(node => {
    const heading = $(node)
    const anchor = heading.find('a').first()
    const title = clean(anchor.text())
    const address = link(anchor.attr('href'), base)
    const section = heading.nextUntil('p.callout')
    const lines = paragraphText($, section)
    const objective = lines.find(line => funding.test(line) && project.test(line))
    if (!title || !address || !objective || exclusion.test(title) ||
        !(/^https:\/\/www\.(?:gov\.br\/trabalho-e-emprego\/|in\.gov\.br\/)/.test(address))) return []
    return [{ title: title + ' — Economia Solidária', url: address, objective, code: title.match(/\d{1,3}\/\d{4}/)?.[0],
      ...submission(lines), links: documentLinks($, section.find('a[href]'), base) }]
  }), { disambiguateCodes: true, allowEmpty: true })
} }

const healthUrl = host + '/saude/pt-br/acesso-a-informacao/participacao-social/chamamentos-publicos'
const health = { id: 'ms', name: 'Ministério da Saúde', url: healthUrl, async collect({ fetch }) {
  const index = await page(fetch, healthUrl)
  const years = directLinks(index.$, index.$('#content a.govbr-card-content'), index.url, /^20\d{2}$/)
    .filter(item => samePortal(item.url, new URL(healthUrl).pathname + '/')).sort((a, b) => b.title.localeCompare(a.title)).slice(0, 2)
  if (!years.length) throw new Error('Índice anual de chamamentos da Saúde ausente.')
  const notices = []
  for (const year of years) {
    let address = year.url.replace(/\/$/, '') + '/' + year.title
    const seen = new Set()
    while (address) {
      if (seen.has(address) || seen.size >= 25) throw new Error('Paginação anual de chamamentos da Saúde inválida.')
      seen.add(address)
      const doc = await page(fetch, address)
      const heads = doc.$('#content h2.tileHeadline a.summary')
      if (!heads.length) throw new Error('Página de chamamentos da Saúde sem registros.')
      notices.push(...directLinks(doc.$, heads, doc.url, /chamamento.*(?:pronon|pronas|saúde digital|pesquisa|ciência|sctie|sectics|ppgmds)/i)
        .filter(item => samePortal(item.url, new URL(healthUrl).pathname + '/')))
      address = link(doc.$('#content a.proximo').attr('href'), doc.url)
      if (address && !samePortal(address, new URL(healthUrl).pathname + '/')) throw new Error('Destino inesperado na paginação da Saúde.')
    }
  }
  return result(await loadNotices(notices, async notice => {
    const doc = await page(fetch, notice.url)
    const content = doc.$('#content')
    const lines = editorial(doc.$, content)
    const evidence = lines.find(line => funding.test(line) && line.length > 35)
    if (!evidence && !/PRO(?:NON|NAS)/i.test(notice.title)) return null
    if (!project.test(lines.join(' '))) return null
    return { ...notice, objective: lines.find(line => /objeto|sele[çc][ãa]o de proj|apresenta[çc][ãa]o de proj/i.test(line)) || evidence,
      ...submission(lines), links: documentLinks(doc.$, content.find('a[href*="edital"], a[href*="in.gov.br/"]'), doc.url) }
  }), { allowEmpty: true })
} }

const justiceUrl = host + '/mj/pt-br/assuntos/sua-protecao/politicas-sobre-drogas/editais'
const justice = { id: 'mjsp', name: 'Ministério da Justiça – SENAD', url: justiceUrl, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, justiceUrl)
  const content = $('#content-core')
  if (!content.length) throw new Error('Índice de editais da SENAD ausente.')
  return result(content.find('a[href]').toArray().flatMap(node => {
    const anchor = $(node)
    const title = clean(anchor.text())
    const address = link(anchor.attr('href'), base)
    if (!address || !samePortal(address, '/mj/') || exclusion.test(title) ||
        !/sele[çc][ãa]o de .+(?:consultor|propostas?|projetos?)|sele[çc][ãa]o de consultor/i.test(title) ||
        !/projet|propost|por produto|estudo|levantamento|pesquisa|an[áa]lise|diagn[óo]stic/i.test(title)) return []
    const context = clean(anchor.closest('p').text())
    return [{ title, url: address, objective: context.length > title.length ? context : '',
      ...submission([context]), details: { Modalidade: /consultor/i.test(title) ? 'Consultoria por produto' : 'Seleção de projetos' } }]
  }), { allowEmpty: true })
} }

export const ministries = [minc, mma, mtur, mdhc, mte, health, justice]
