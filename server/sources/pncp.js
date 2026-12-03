import { data, today, result, withinWindow } from './shared.js'
const url = 'https://www.gov.br/pncp/'
const endpoint = 'https://pncp.gov.br/api/consulta/v1/contratacoes/proposta'
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export default { id: 'pncp', name: 'PNCP', url, coverage: 'Credenciamentos com prazo nos próximos 45 dias. O recorte consulta até 75 avisos.', async collect({ fetch }) {
  const end = new Date(today())
  end.setUTCDate(end.getUTCDate() + 45)
  const dataFinal = end.toISOString().slice(0, 10).replaceAll('-', '')
  const rows = []
  let expectedPages = 1
  for (let page = 1; page <= 3; page++) {
    const query = new URLSearchParams({ dataFinal, codigoModalidadeContratacao: '12', pagina: String(page), tamanhoPagina: '25' })
    const response = await data(fetch, endpoint + '?' + query, 35_000)
    if (!response) {
      if (page <= expectedPages && page > 1) throw new Error('Uma página esperada do PNCP não foi entregue.')
      break
    }
    if (!Array.isArray(response.data)) throw new Error('Formato de contratações não reconhecido.')
    if (Number.isFinite(response.totalPaginas)) expectedPages = response.totalPaginas
    if (page < expectedPages && response.data.length < 25) throw new Error('Uma página do PNCP chegou incompleta.')
    rows.push(...response.data)
    if (page >= response.totalPaginas || response.data.length < 25) break
  }
  return result(rows.map(row => {
    const brasilia = value => value?.replace(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?)$/, '$1-03:00') || ''
    const deadline = brasilia(row.dataEncerramentoProposta)
    const official = row.orgaoEntidade?.cnpj && row.anoCompra && row.sequencialCompra
    return {
      id: row.numeroControlePNCP, title: row.objetoCompra, code: row.numeroCompra,
      url: official ? `https://pncp.gov.br/app/editais/${row.orgaoEntidade.cnpj}/${row.anoCompra}/${row.sequencialCompra}` : url,
      deadline, opening: brasilia(row.dataAberturaProposta), submissionsOpen: withinWindow(deadline, row.dataAberturaProposta),
      statusLabel: row.situacaoCompraNome, details: { Órgão: row.orgaoEntidade?.razaoSocial,
        Município: [row.unidadeOrgao?.municipioNome, row.unidadeOrgao?.ufSigla].filter(Boolean).join(' – '),
        Modalidade: row.modalidadeNome, Valor: row.valorTotalEstimado > 0 ? currency.format(row.valorTotalEstimado) : undefined,
      },
    }
  }), { allowEmpty: true })
} }
