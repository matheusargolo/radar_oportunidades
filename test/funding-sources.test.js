import assert from 'node:assert/strict'
import test from 'node:test'
import { identitySignals } from '../server/opportunity-identity.js'
import { sources } from '../server/sources/index.js'
import fapemig from '../server/sources/fapemig.js'
import lacuna from '../server/sources/lacuna.js'

test('o Lacuna Fund fecha uma chamada vencida mesmo se o portal conserva o selo de aberta', async () => {
  const fetch = async () => new Response(`<main><section>
    <header><h2>Research datasets</h2><p>Research funding</p></header>
    <div class="prose-body">Full proposals are due 13 November 2020.</div>
    <p>Open opportunity</p><a href="/rfp">View the RFP</a>
  </section></main>`)
  const { items } = await lacuna.collect({ fetch })
  assert.equal(items[0].deadline, '2020-11-13')
  assert.equal(items[0].submissionsOpen, false)
  assert.equal(items[0].statusLabel, 'Inscrições encerradas')
})

test('a FAPEMIG rejeita um catálogo incompleto e preserva o prazo com fuso quando a coleta é completa', async () => {
  const row = { id: 77, titulo: 'Chamada FAPEMIG 12/2020', numero: '12/2020', slug: 'chamada-fapemig-12-2020',
    valor: '175000.00', status_chamada: 'aberta', data_fim_submissao: '2020-11-13 17:30:00' }
  const fetch = async address => {
    const page = Number(new URL(address).searchParams.get('page'))
    return Response.json({ data: [row], pagination: { page, total_pages: 2, total: 2 } })
  }
  await assert.rejects(fapemig.collect({ fetch }), /catálogo completo/)
  const { items, records } = await fapemig.collect({
    fetch: async () => Response.json({ data: [row], pagination: { page: 1, total_pages: 1, total: 1 } }),
  })
  assert.equal(items[0].deadline, '2020-11-13T17:30:00-03:00')
  assert.equal(records[0].funding[0].amount, 175000)
})

test('as rodadas da Internet Society Foundation não compartilham identidade pelo endereço reutilizado', () => {
  const source = sources.find(item => item.id === 'isoc')
  assert.deepEqual(identitySignals(source.id, { url: source.url }, {}), [])
})
