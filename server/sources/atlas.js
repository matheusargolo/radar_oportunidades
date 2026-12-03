import { link, page, result, withinWindow } from './shared.js'
import { addFapemigSchedules } from './fapemig-schedule.js'
const url = 'https://trasatti.github.io/Atlas/'
export default { id: 'atlas', name: 'Atlas da Inovação', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, url)
  const file = link($('script[src*="atlas-v2-dados.js"]').attr('src'), base)
  if (!file || new URL(file).origin !== new URL(url).origin) throw new Error('Dados públicos do Atlas não encontrados.')
  const response = await fetch(file, { signal: AbortSignal.timeout(18_000) })
  if (!response.ok) throw new Error(`O Atlas respondeu com HTTP ${response.status}.`)
  const json = (await response.text()).match(/window\.ATLAS2\s*=\s*(\{[\s\S]*\})\s*;?\s*$/)?.[1]
  const { chamadas } = JSON.parse(json)
  const entries = chamadas.map(row => ({
    id: row.id, title: row.titulo, url: link(row.link || row.edital, base), objective: row.resumo,
    deadline: row.encerramento, opening: row.abertura, statusLabel: row.status, submissionsOpen: row.status === 'aberta' && (!row.encerramento || withinWindow(row.encerramento, row.abertura)),
    details: { Agência: row.agenciaNome, Região: row.regiao || row.abrangencia, Valor: row.valor, Público: row.publico },
  }))
  return result(await addFapemigSchedules(entries, fetch))
} }
