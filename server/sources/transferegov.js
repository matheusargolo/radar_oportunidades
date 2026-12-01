import { data, result, today, withinWindow } from './shared.js'
const url = 'https://www.gov.br/transferegov/pt-br/sistemas/acesso-livre'
const endpoint = 'https://api-publica.transferegov.gestao.gov.br/discricionarias/todos-programas'
export default { id: 'transferegov', name: 'Transferegov', url, async collect({ fetch }) {
  const programs = []
  for (let page = 1; ; page++) {
    const params = new URLSearchParams({ ano_programa: today().slice(0, 4), chamamento_projeto: 'SIM', pagina: String(page), tamanho_da_pagina: '200' })
    const payload = await data(fetch, endpoint + '?' + params)
    const rows = Array.isArray(payload) ? payload : payload?.data
    if (!Array.isArray(rows) || (payload.page_number !== undefined && payload.page_number !== page)) {
      throw new Error('Formato ou página dos programas não reconhecidos.')
    }
    programs.push(...rows)
    if (page >= payload.total_pages || rows.length < 200) break
  }
  return result(programs.map(row => ({
    id: String(row.id_programa), code: row.cod_programa, title: row.nome_programa,
    url: endpoint + '?' + new URLSearchParams({ id_programa: String(row.id_programa), tamanho_da_pagina: '1' }),
    objective: row.descricao, deadline: row.dt_prog_fim_receb_prop,
    submissionsOpen: row.expiracao_prog_prop_voluntaria !== 'PROG_EXPIRADO' && withinWindow(row.dt_prog_fim_receb_prop, row.dt_prog_ini_receb_prop),
    statusLabel: row.sit_programa, details: { Órgão: row.desc_orgao_sup_programa, Modalidade: row.modalidade_programa, Situação: row.sit_programa, 'Início do recebimento': row.dt_prog_ini_receb_prop },
  })), { allowEmpty: true })
} }
