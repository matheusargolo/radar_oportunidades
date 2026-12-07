import { useEffect, useMemo, useState } from 'react'
import { CircleAlert, Search } from 'lucide-react'
import { OpportunityResults } from './sources/opportunity-results.jsx'
import { decisionOrder } from './sources/opportunity-actions.jsx'
import { api } from './api.js'
import { compilePanelQuery, indexPanelCatalog, maxQueryLength, searchPanel } from '../server/opportunity-search.js'
import { orderSources } from './source-order.js'
import { OpportunityDialog } from './sources/opportunity-dialog.jsx'
import { SavePanelAlert } from './alerts.jsx'

const pageSize = 24
const quantity = new Intl.NumberFormat('pt-BR')

export function Panel({ revision, watch }) {
  const [catalog, setCatalog] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [filterLoading, setFilterLoading] = useState(false)
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState(() => ({ query: compilePanelQuery(''), text: '' }))
  const [sourceId, setSourceId] = useState('')
  const [openOnly, setOpenOnly] = useState(true)
  const [limit, setLimit] = useState(pageSize)
  const [detail, setDetail] = useState(null)
  const [retry, setRetry] = useState(0)
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    api('opportunities?view=opportunities').then(data => {
      if (active) setCatalog(data)
    }).catch(failure => {
      if (active) setError(failure.message)
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [revision, retry])

  const [selectedCatalog, setSelectedCatalog] = useState(null)
  useEffect(() => {
    if (!sourceId) return
    let active = true
    setFilterLoading(true)
    setError('')
    api('opportunities?' + new URLSearchParams({ view: 'opportunities', source: sourceId }))
      .then(data => { if (active) setSelectedCatalog({ id: sourceId, revision, data }) })
      .catch(failure => { if (active) setError(failure.message) })
      .finally(() => { if (active) setFilterLoading(false) })
    return () => { active = false }
  }, [sourceId, revision, retry])
  const scoped = sourceId ? (selectedCatalog?.id === sourceId && selectedCatalog.revision === revision && selectedCatalog.data) : catalog
  const pending = loading || Boolean(sourceId && filterLoading)
  const index = useMemo(() => scoped ? indexPanelCatalog(scoped) : [], [scoped])
  const sources = catalog ? orderSources(catalog.sources) : []
  const missing = sources.filter(source => !source.syncedAt)
  const decisions = watch.decisions
  const results = useMemo(() => search.query ? searchPanel(index, { query: search.query, sourceId, openOnly }, now)
    .sort((a, b) => decisionOrder(decisions?.[a.item.id]) - decisionOrder(decisions?.[b.item.id])) : [],
  [index, search, sourceId, openOnly, now, decisions])
  const detailPath = detail?.item.detailOrigin
    ? 'sources/' + detail.item.detailOrigin.sourceId + '/details?' + new URLSearchParams({ item: detail.item.detailOrigin.legacyId })
    : null

  function submit(event) {
    event.preventDefault()
    try {
      setSearch({ query: compilePanelQuery(draft), text: draft.trim() })
    } catch (failure) {
      if (!(failure instanceof SyntaxError)) throw failure
      setSearch({ error: failure.message })
    }
    setLimit(pageSize)
  }

  return <section className="source-view panel-view" aria-labelledby="panel-title">
    <header className="source-heading panel-heading">
      <div><h1 id="panel-title">Painel</h1><p>Encontre oportunidades nas fontes selecionadas no seu perfil.</p></div>
    </header>
    <div className="panel-search">
      <form role="search" aria-label="Busca do Painel" onSubmit={submit}>
        <label htmlFor="panel-query">Buscar oportunidades</label>
        <div className="panel-query">
          <div className="search">
            <Search size={19} />
            <input id="panel-query" type="search" maxLength={maxQueryLength} value={draft}
              placeholder="Ex.: solar -bolsa"
              aria-invalid={search.error ? true : undefined}
              aria-describedby={search.error ? 'panel-query-error' : undefined}
              onChange={event => setDraft(event.target.value)} />
          </div>
          <button className="source-refresh" type="submit">Buscar</button>
        </div>
      </form>
      {search.error && <p className="notice" id="panel-query-error" role="alert"><CircleAlert size={17} />{search.error}</p>}
      <details className="panel-help">
        <summary>Operadores de busca</summary>
        <ul>
          <li><code>energia inovação</code> exige os dois termos. Você também pode usar <code>E</code> ou <code>AND</code>.</li>
          <li><code>"energia solar"</code> busca a frase exata.</li>
          <li><code>solar OU eólica</code> aceita qualquer um dos termos. Você também pode usar <code>OR</code> ou <code>|</code>.</li>
          <li><code>energia -bolsa</code> exclui resultados com bolsa. Você também pode usar <code>NÃO</code> ou <code>NOT</code>.</li>
          <li><code>(solar OU eólica) -bolsa</code> agrupa alternativas e aplica a exclusão a ambas.</li>
          <li><code>fonte:Finep</code>, <code>título:energia</code>, <code>código:01/2026</code> e <code>status:"inscrições abertas"</code> buscam em campos específicos.</li>
        </ul>
      </details>
      <div className="source-controls panel-filters">
        <div className="panel-filter">
          <label htmlFor="panel-source">Fonte</label>
          <select id="panel-source" value={sourceId} onChange={event => {
            setSourceId(event.target.value)
            setLimit(pageSize)
          }}>
            <option value="">Todas as minhas fontes</option>
            {sources.map(source => <option key={source.id} value={source.id}>{source.name}</option>)}
          </select>
        </div>
        <div className="panel-filter">
          <label htmlFor="panel-availability">Disponibilidade</label>
          <select id="panel-availability" value={openOnly ? 'open' : 'all'} onChange={event => {
            setOpenOnly(event.target.value === 'open')
            setLimit(pageSize)
          }}>
            <option value="open">Aceitando propostas ou inscrições</option>
            <option value="all">Todas as situações</option>
          </select>
        </div>
      </div>
      {search.text && search.text === draft.trim() && sources.length > 0 &&
        <SavePanelAlert query={search.text} sourceId={sourceId} openOnly={openOnly} />}
    </div>

    {error && <div className="notice" role="alert"><CircleAlert size={18} />
      <span>{error} {catalog && 'Exibindo a última cópia carregada.'}</span>
      <button className="account-link" type="button" onClick={() => setRetry(value => value + 1)}>Tentar novamente</button>
    </div>}
    {pending && <p className="source-empty" role="status">Carregando oportunidades…</p>}
    {missing.length > 0 && <details className="panel-coverage">
      <summary>{missing.length === 1 ? '1 fonte ainda sem cópia' : `${missing.length} fontes ainda sem cópia`}</summary>
      <p>{missing.map(source => source.name).join(', ')}. Use <strong>Atualizar minhas fontes</strong> para coletar os dados.</p>
    </details>}
    {catalog && !search.error && <>
      <div className="source-meta panel-results" role="status">
        <strong>{quantity.format(results.length)} {results.length === 1 ? 'oportunidade' : 'oportunidades'}</strong>
        {results.length > 0 && <span>{search.text ? 'Por decisão, relevância e prazo' : 'Por decisão e prazo'}</span>}
      </div>
      {!results.length && !pending && <p className="source-empty">
        {openOnly ? 'Nenhuma oportunidade disponível para os filtros atuais.' : 'Nenhuma oportunidade para os filtros atuais.'}
      </p>}
      <OpportunityResults items={results.slice(0, limit).map(result => result.item)} now={now} showSource watch={watch}
        onDetails={(item, presentation) => setDetail({ item, source: sources.find(source => source.id === item.sourceId), ...presentation })} />
      {results.length > limit && <button className="source-more" type="button" onClick={() => setLimit(value => value + pageSize)}>
        Carregar mais ({limit} de {results.length})
      </button>}
    </>}
    {detail && <OpportunityDialog {...detail} detailPath={detailPath} watch={watch} onClose={() => setDetail(null)} />}
  </section>
}
