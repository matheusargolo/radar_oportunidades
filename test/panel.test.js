import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compilePanelQuery, indexPanelCatalog, searchPanel } from '../server/opportunity-search.js'

const sources = [
  { id: 'finep', name: 'Finep' },
  { id: 'transferegov', name: 'Transferegov Brasil' },
]
const item = (id, fields) => ({
  id, sourceId: 'finep', title: 'Pesquisa aplicada', objective: '', deadline: '',
  code: '01/2026', statusLabel: 'Inscrições abertas', submissionsOpen: true, ...fields,
})
const index = indexPanelCatalog({ sources, items: [
  item('solar', { title: 'Pesquisa em energia solar', deadline: '2026-12-03' }),
  item('hidrogenio', { sourceId: 'transferegov', title: 'Produção de hidrogênio', details: { Tema: ['Energia limpa'] } }),
  item('bolsa', { title: 'Bolsa de energia solar', objective: 'Apoio à pesquisa' }),
  item('encerrada', { title: 'Capacitação em energia solar', deadline: '2026-12-02T12:00:00-03:00' }),
  item('fechada', { title: 'Energia solar no ensino', statusLabel: 'Em análise', submissionsOpen: false }),
] })
const now = new Date('2026-12-02T16:00:00Z')
const find = (text, filters) => searchPanel(index, {
  query: compilePanelQuery(text), sourceId: '', openOnly: true, ...filters,
}, now).map(({ item }) => item.id)

test('Painel exige propostas abertas por padrão e aplica filtro de fonte e prazo com fuso', () => {
  assert.deepEqual(find(''), ['solar', 'bolsa', 'hidrogenio'])
  assert.deepEqual(find('energia', { sourceId: 'transferegov' }), ['hidrogenio'])
  assert.deepEqual(find('título:"energia solar"', { openOnly: false }), ['solar', 'bolsa', 'encerrada', 'fechada'])
})

test('busca conjuga termos, frases, alternativas, exclusões e campos', () => {
  assert.deepEqual(find('("ENERGIA  SOLAR" OU hidrogenio) -bolsa'), ['solar', 'hidrogenio'])
  assert.deepEqual(find('energia AND pesquisa NÃO bolsa'), ['solar'])
  assert.deepEqual(find('fonte:"Transferegov Brasil" E energia AND código:01/2026'), ['hidrogenio'])
  assert.deepEqual(find('status:"inscrições abertas" -fonte:finep'), ['hidrogenio'])
  assert.deepEqual(find('energia -("energia solar" | hidrogênio)'), [])
  assert.deepEqual(find('ener'), [])
})

test('busca apresenta erro para operadores incompletos e rejeita campos desconhecidos', () => {
  for (const query of ['"energia', 'solar OU', 'solar E )', '(-bolsa', 'titulo:', 'ano:2026', '""', '-']) {
    assert.throws(() => compilePanelQuery(query), SyntaxError, query)
  }
})
