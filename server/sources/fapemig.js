import { load } from 'cheerio'
import { addFapemigSchedules } from './fapemig-schedule.js'
import { submissionFields } from './funding-fields.js'
import { clean, data, link, result } from './shared.js'

const url = 'https://fapemig.br/oportunidades/chamadas-e-editais'
const api = 'https://api.site.fapemig.br/wp-json/fapemig-chamadas-e-editais/v1/chamadas'
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const text = html => clean(load(html || '', null, false).text())
const localTime = value => /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(value || '')
  ? value.replace(' ', 'T') + '-03:00' : value || ''

export default { id: 'fapemig', name: 'FAPEMIG', url, async collect({ fetch }) {
  const request = number => data(fetch, api + '?per_page=50&page=' + number)
  const first = await request(1)
  const count = first?.pagination?.total_pages
  if (!Number.isInteger(count) || count < 0 || count > 100 || !Array.isArray(first.data)) {
    throw new Error('A paginação da API de chamadas da FAPEMIG mudou.')
  }
  const pages = [first]
  for (let number = 2; number <= count; number++) pages.push(await request(number))
  if (pages.some((page, index) => !Array.isArray(page?.data) || Number(page.pagination?.page) !== index + 1) ||
      new Set(pages.flatMap(page => page.data.map(row => row.id))).size !== first.pagination.total) {
    throw new Error('A API da FAPEMIG não retornou o catálogo completo.')
  }
  const rows = pages.flatMap(page => page.data)
  const entries = rows.filter(row => Number(row.valor) > 0 || /proj[eé]to|pesquisa|inova[çc][ãa]o/i.test(text(row.o_que_pode_ser_financiado)))
    .map(row => {
      const { id, numero, slug, titulo, valor, fluxo_tipo, status_chamada } = row
      if (!id || !titulo || !/^[a-z0-9-]+$/.test(slug || '')) throw new Error('Chamada da FAPEMIG sem identificador ou endereço.')
      const deadline = localTime(row.data_fim_submissao)
      const start = localTime(row.data_inicio_submissao)
      const continuous = fluxo_tipo === 'continuo' || status_chamada === 'fluxo_continuo'
      const schedule = submissionFields({ deadline, start, continuous, open: /^(?:aberta|fluxo_continuo)$/.test(status_chamada),
        closed: /^(?:encerrada|em_analise|resultados)$/.test(status_chamada) })
      const links = (row.anexos || []).flatMap(attachment => {
        const address = link(attachment.url_anexo, api)
        return address ? [{ url: address, label: attachment.descricao || 'Documento oficial' }] : []
      })
      return { id: String(id), code: numero, title: titulo, url: url + '/' + slug, ...schedule,
        objective: text(row.descricao_chamada), links,
        funding: Number(valor) > 0 ? [{ amount: Number(valor), currency: 'BRL', type: 'total' }] : [],
        details: { Agência: 'FAPEMIG', Financiamento: Number(valor) > 0 ? money.format(valor) : '', Público: text(row.quem_pode_participar),
          'Itens financiáveis': text(row.o_que_pode_ser_financiado) } }
    })
  const normalized = result(await addFapemigSchedules(entries, fetch), { allowEmpty: true })
  const selected = new Map(normalized.records.map(entry => [entry.id, entry]))
  return { ...normalized, records: rows.map(row => {
    const entry = selected.get(String(row.id))
    return entry ? { ...row, opening: entry.opening, participation: entry.participation, funding: entry.funding } : row
  }) }
} }
