import assert from 'node:assert/strict'
import { test } from 'node:test'
import { load } from 'cheerio'
import { readFaperj } from '../server/sources/faperj.js'
import softex from '../server/sources/softex.js'

test('a FAPERJ usa só a data vigente da fase de submissão', () => {
  const $ = load(`<div class="tamanho-fonte">
    <p><a href="edital.pdf">Edital FAPERJ Nº 01/2026</a><br>
    Submissão de propostas: 19/02/2026 a <span style="text-decoration: line-through;">13/03/2026</span> 19/03/2026<br>
    Divulgação do resultado: 28/05/2026</p>
  </div>`)
  const [item] = readFaperj({ $, url: 'https://www.faperj.br/?id=28.5.7' })
  assert.equal(item.deadline, '2026-03-19')
  assert.equal(item.url, 'https://www.faperj.br/edital.pdf')
  assert.equal(item.details.Cronograma.length, 2)
})

test('a Softex recupera o documento de cada item pelo link do widget', async () => {
  const html = `<div class="acf-item-edital" data-post-id="146821">
    <span>009 / 2026</span>
    <div data-ha-element-link='{"url":"/download/retificacao/"}'><div class="elementor-heading-title">Retificação da Chamada</div></div>
    <div class="data-publicacao-fase-edital">28/10/2026</div>
  </div>`
  const { items } = await softex.collect({ fetch: async () => new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }) })
  assert.equal(items[0].id, '146821')
  assert.equal(items[0].statusLabel, 'Retificação')
  assert.equal(items[0].details.Publicação, '28/10/2026')
  assert.equal(items[0].url, 'https://softex.br/download/retificacao/')
})

test('a CAPES mantém documentos com o mesmo número e páginas distintas', async () => {
  const { default: capes } = await import('../server/sources/capes.js')
  const html = `<div id="page-document">
    <h2>Editais abertos</h2><ul><li><a href="/edital-1">Edital 1/2026</a></li></ul>
    <h2>Resultados</h2><ul><li><a href="/edital-1-resultado">Resultado do edital 1/2026</a></li></ul>
    <h2>Editais encerrados</h2><ul><li><a href="/edital-2">Edital 2/2026</a></li></ul>
  </div>`
  const { items } = await capes.collect({ fetch: async () => new Response(html) })
  assert.deepEqual(items.map(({ id }) => id), [
    'https://www.gov.br/edital-1', 'https://www.gov.br/edital-1-resultado', '2/2026',
  ])
})
