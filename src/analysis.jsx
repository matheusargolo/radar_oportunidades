import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, CalendarDays, CircleAlert, Search } from 'lucide-react'
import { compilePanelQuery, indexPanelCatalog, maxQueryLength, searchPanel } from '../server/opportunity-search.js'
import { compareDeadlines, deadlineDay, displayOpportunityDate, opportunityState, opportunityStatus } from '../server/opportunities.js'
import { api } from './api.js'
import { SavePanelAlert } from './alerts.jsx'
import { OpportunityDialog } from './sources/opportunity-dialog.jsx'

const decisions = [
  ['review', 'Para avaliar'], ['prioritize', 'Priorizar'], ['watch', 'Acompanhar'], ['dismiss', 'Descartar'],
]
const efforts = [
  ['unset', 'A estimar'], ['low', 'Baixo'], ['medium', 'Médio'], ['high', 'Alto'],
]
const ongoing = new Set(['open', 'upcoming', 'unknown', 'inProgress'])
const statusOrder = { open: 0, upcoming: 1, unknown: 2, inProgress: 3, suspended: 4, closed: 5, cancelled: 6 }
const initialReview = { decision: 'review', effort: 'unset' }
const pageSize = 16
const equivalents = [
  ['inteligência artificial', 'artificial intelligence'],
  ['aprendizado de máquina', 'machine learning'],
  ['mudanças climáticas', 'climate change'],
  ['energia renovável', 'renewable energy'],
  ['futuro do trabalho', 'future of work'],
]

function alternativeFor(value) {
  const term = value.trim().replace(/^"|"$/g, '').toLocaleLowerCase('pt-BR')
  const pair = equivalents.find(terms => terms.includes(term))
  return pair?.find(candidate => candidate !== term)
}

function deadlineHint(status, deadline, now) {
  if (status !== 'open' || !deadline) return null
  const days = (Date.parse(deadlineDay(deadline)) - Date.parse(deadlineDay(now.toISOString()))) / 86_400_000
  return days === 0 ? 'Termina hoje' : days === 1 ? 'Termina amanhã' : days > 1 && days <= 7 ? `Faltam ${days} dias` : null
}

function AnalysisRow({ item, source, review, saving, now, onSave, onDetails, portfolio, monitor, onMonitor }) {
  const [note, setNote] = useState(review.note ?? '')
  const { status, deadline } = opportunityState(item, now)
  const hint = deadlineHint(status, deadline, now)
  const changedDeadline = monitor?.deadline && deadline && monitor.deadline !== deadline
  const changedStatus = monitor && monitor.status !== status &&
    (['cancelled', 'suspended'].includes(status) || (status === 'open' && ['cancelled', 'suspended', 'closed'].includes(monitor.status)))
  const origins = [...new Set(item.origins.map(origin => origin.portalName ?? origin.sourceName))]
  const conditional = item.timeline.some(step => step.type === 'submission' && step.requires?.length)
  const eligibility = item.eligibility ?? item.details?.['Público-alvo']
  const terms = [item.attributes?.Condição, item.modalities?.join(', ')].filter(Boolean)
  const noConditions = !eligibility && !terms.length && !conditional
  const details = { item, source, open: status === 'open', statusText: opportunityStatus(item, now) }

  return <li className="analysis-row">
    <div className="analysis-title">
      <div className="record-overline">
        <span className={'badge ' + (status === 'open' ? 'open' : 'closed')}>{details.statusText}</span>
        <span className="panel-source">{origins.join(' · ')}</span>
      </div>
      <h2><button type="button" aria-haspopup="dialog" onClick={() => onDetails(details)}>{item.title}</button></h2>
      <a href={item.url} target="_blank" rel="noreferrer">Ver publicação <ArrowUpRight size={15} /></a>
    </div>
    <dl className="analysis-facts">
      <div>
        <dt>Prazo de entrada</dt>
        <dd><CalendarDays size={16} aria-hidden="true" />{deadline ? displayOpportunityDate(deadline)
          : item.participation.conflict ? 'Prazos divergentes'
          : item.participation.regime === 'continuous' && status === 'open' ? 'Fluxo contínuo'
          : status === 'inProgress' ? 'Entrada encerrada' : 'Sem prazo informado'}</dd>
        {hint && <dd className="analysis-urgent">{hint}</dd>}
      </div>
      <div>
        <dt>Condições de submissão</dt>
        {eligibility && <dd className="analysis-condition">{eligibility}</dd>}
        {terms.length > 0 && <dd className="analysis-condition">{terms.join(' · ')}</dd>}
        {conditional && <dd>Há etapas com pré-requisitos.</dd>}
        {noConditions && <dd>Consulte as condições na publicação.</dd>}
      </div>
    </dl>
    {onSave && <div className="analysis-review">
      <label>Minha decisão
        <select aria-label={'Minha decisão para ' + item.title} value={review.decision} disabled={saving} onChange={event => onSave(item.id, { decision: event.target.value })}>
          {decisions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </label>
      <label>Esforço estimado
        <select aria-label={'Esforço estimado para ' + item.title} value={review.effort} disabled={saving} onChange={event => onSave(item.id, { effort: event.target.value })}>
          {efforts.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </label>
      {portfolio && <>
        <form onSubmit={event => { event.preventDefault(); onSave(item.id, { note }) }}>
          <label>Próxima ação<input value={note} onChange={event => setNote(event.target.value)} maxLength={500} /></label>
          <button className="account-link" type="submit" disabled={saving || note.trim() === (review.note ?? '')}>Salvar próxima ação</button>
        </form>
        <button className="account-link" type="button" aria-pressed={Boolean(monitor)} disabled={saving}
          onClick={() => onMonitor(item.id, !monitor)}>Acompanhar alterações</button>
        {(changedDeadline || changedStatus) && <div>
          {changedDeadline && <p>Prazo alterado de {displayOpportunityDate(monitor.deadline)} para {displayOpportunityDate(deadline)}.</p>}
          {changedStatus && <p>{status === 'open' ? 'Inscrições reabertas.' : details.statusText}</p>}
          <button className="account-link" type="button" disabled={saving} onClick={() => onMonitor(item.id, true)}>Marcar como visto</button>
        </div>}
      </>}
    </div>}
  </li>
}

export function Analysis({ revision, sources, batchId }) {
  const [data, setData] = useState(null)
  const [sourceId, setSourceId] = useState('')
  const [portfolio, setPortfolio] = useState(false)
  const [availability, setAvailability] = useState('ongoing')
  const [decision, setDecision] = useState('')
  const [effort, setEffort] = useState('')
  const [ordering, setOrdering] = useState('deadline')
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')
  const [savedQuery, setSavedQuery] = useState('')
  const [queries, setQueries] = useState([])
  const [limit, setLimit] = useState(pageSize)
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [pending, setPending] = useState(null)
  const [loading, setLoading] = useState(true)
  const [retry, setRetry] = useState(0)
  const [now, setNow] = useState(() => new Date())
  const initialized = useRef(false)
  const alternative = alternativeFor(draft)

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    api('analysis?' + new URLSearchParams({ source: portfolio || batchId ? '' : sourceId, portfolio: portfolio ? '1' : '0',
      ...(batchId && { batch: batchId }) })).then(result => {
      if (!active) return
      setData({ ...result, scope: sourceId, revision, portfolio })
      if (result.queries) setQueries(result.queries)
      if (!initialized.current) {
        initialized.current = true
        setSavedQuery(result.query)
        setQueries(result.queries)
        setDraft(result.query)
        setQuery(batchId ? '' : result.query)
      }
    }).catch(error => { if (active) setError(error.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [sourceId, revision, retry, portfolio, batchId])

  const current = data?.scope === sourceId && data.revision === revision && data.portfolio === portfolio ? data : null
  const index = useMemo(() => current ? indexPanelCatalog(current.catalog) : [], [current])
  const matches = useMemo(() => searchPanel(index, { query: compilePanelQuery(portfolio ? '' : query) }, now)
    .map(result => ({ ...result, status: opportunityState(result.item, now).status }))
    .filter(({ open, status }) => batchId || portfolio || availability === 'all' || (availability === 'open' ? open : ongoing.has(status))),
  [index, query, now, availability, portfolio, batchId])
  const counts = Object.fromEntries(decisions.map(([key]) => [key, 0]))
  const visible = matches.filter(({ item }) => {
    const review = current?.reviews[item.id] ?? initialReview
    if (portfolio) return ['prioritize', 'watch'].includes(review.decision)
    if (effort && review.effort !== effort) return false
    counts[review.decision]++
    return !decision || review.decision === decision
  })
  if (portfolio || ordering === 'deadline') visible.sort((a, b) => statusOrder[a.status] - statusOrder[b.status] ||
    compareDeadlines(a.deadline, b.deadline) || b.score - a.score)
  const missing = current?.catalog.sources.filter(source => !source.syncedAt) ?? []
  const profileSources = new Set(sources.map(source => source.id))
  const detailPath = detail?.item.detailOrigin ? 'sources/' + detail.item.detailOrigin.sourceId + '/details?' +
    new URLSearchParams({ item: detail.item.detailOrigin.legacyId, ...(batchId && { explore: '1' }) }) : null

  async function runSearch(event, remember) {
    event.preventDefault()
    const value = draft.trim()
    setError('')
    setFeedback('')
    try {
      compilePanelQuery(value)
      setQuery(value)
      setLimit(pageSize)
      if (remember) {
        setPending('area')
        const result = await api('analysis/area', 'PUT', { query: value })
        setSavedQuery(result.query)
        setFeedback(value ? 'Busca da área salva.' : 'Busca da área removida.')
      }
    } catch (error) {
      setError(error.message)
    } finally {
      if (remember) setPending(null)
    }
  }

  async function saveReview(id, fields) {
    setPending(id)
    setError('')
    setFeedback('')
    try {
      const path = 'analysis/reviews/' + id + '?' + new URLSearchParams({ source: portfolio ? '' : sourceId })
      const review = await api(path, 'PATCH', fields)
      setData(previous => previous && { ...previous, reviews: { ...previous.reviews, [id]: review } })
      setFeedback('Triagem salva.')
    } catch (error) {
      setError(error.message)
    } finally {
      setPending(null)
    }
  }

  async function removeUnavailable(id) {
    setPending(id)
    setError('')
    try {
      await api('analysis/reviews/' + id, 'DELETE')
      setData(previous => ({ ...previous, unavailable: previous.unavailable.filter(row => row.id !== id) }))
    } catch (error) {
      setError(error.message)
    } finally {
      setPending(null)
    }
  }

  async function saveMonitor(id, enabled) {
    setPending(id)
    setError('')
    try {
      const { checkpoint } = await api('analysis/monitors/' + id, 'PUT', { enabled })
      setData(previous => ({ ...previous, monitors: { ...previous.monitors, [id]: checkpoint } }))
    } catch (error) {
      setError(error.message)
    } finally {
      setPending(null)
    }
  }

  function filter(setter, value) {
    setter(value)
    setLimit(pageSize)
  }

  return <section className="source-view analysis-view" aria-labelledby="analysis-title">
    <header className="source-heading panel-heading">
      <div><h1 id="analysis-title">Análises</h1><p>Encontre chamadas da sua área e decida onde investir seu tempo.</p></div>
    </header>
    {batchId ? <div className="panel-search">
      <a href="#analises" className="account-link">Voltar a Análises</a>
      {current?.batch && <p>Alerta de {displayOpportunityDate(current.batch.day)} · {current.batch.total} oportunidades.
        {current.batch.total > current.catalog.items.length && ' Alguns itens estão fora do catálogo atual.'}</p>}
    </div> : <div className="analysis-decisions" role="group" aria-label="Visão de Análises">
      <button type="button" aria-pressed={!portfolio} onClick={() => filter(setPortfolio, false)}>Buscar chamadas</button>
      <button type="button" aria-pressed={portfolio} onClick={() => filter(setPortfolio, true)}>Acompanhadas</button>
    </div>}
    {!portfolio && !batchId && <div className="panel-search">
      <form role="search" aria-label="Busca da minha área" onSubmit={event => runSearch(event, false)}>
        <label htmlFor="analysis-query">Tema ou área de pesquisa</label>
        <div className="panel-query">
          <div className="search"><Search size={18} aria-hidden="true" />
            <input id="analysis-query" type="search" value={draft} maxLength={maxQueryLength} disabled={loading && !data}
              placeholder={'Ex.: "ciência de dados" OU "IA aplicada"'} onChange={event => setDraft(event.target.value)} />
          </div>
          <button className="source-refresh" type="submit" disabled={loading && !data}>Buscar</button>
        </div>
        <div className="analysis-area">
          <button type="button" className="account-link" disabled={!data || pending !== null || draft.trim() === savedQuery}
            onClick={event => runSearch(event, true)}>Salvar como minha área</button>
          {savedQuery && <span>Área salva: {savedQuery}</span>}
          {alternative && <button type="button" className="account-link" onClick={() => {
            const expanded = '"' + draft.trim().replace(/^"|"$/g, '') + '" OU "' + alternative + '"'
            setDraft(expanded)
            filter(setQuery, expanded)
          }}>Incluir “{alternative}” na busca</button>}
        </div>
        {queries.length > 1 && <label>Buscas salvas
          <select value={queries.includes(query) ? query : ''} onChange={event => {
            const value = event.target.value
            setDraft(value)
            filter(setQuery, value)
          }}>
            <option value="">Selecionar uma busca</option>
            {queries.map(value => <option key={value}>{value}</option>)}
          </select>
        </label>}
      </form>
      <div className="analysis-filters">
        <label>Fonte<select value={sourceId} disabled={pending !== null} onChange={event => filter(setSourceId, event.target.value)}>
          <option value="">Todas as minhas fontes</option>
          {sources.map(source => <option key={source.id} value={source.id}>{source.name}</option>)}
        </select></label>
        <label>Disponibilidade<select value={availability} onChange={event => filter(setAvailability, event.target.value)}>
          <option value="ongoing">Abertas, futuras ou em análise</option><option value="open">Só inscrições abertas</option>
          <option value="all">Todas, incluindo encerradas</option>
        </select></label>
        <label>Esforço<select value={effort} onChange={event => filter(setEffort, event.target.value)}>
          <option value="">Todos os níveis</option>{efforts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Ordenar por<select value={ordering} onChange={event => filter(setOrdering, event.target.value)}>
          <option value="deadline">Prazo mais próximo</option><option value="relevance">Relevância da busca</option>
        </select></label>
      </div>
      <details className="panel-help">
        <summary>Como estimar o esforço</summary>
        <p><strong>Baixo</strong> para adaptar material já pronto. <strong>Médio</strong> para preparar proposta ou documentação nova.
          {' '}<strong>Alto</strong> para articular equipe, parceria ou documentação extensa.</p>
      </details>
      {query && query === draft.trim() && <SavePanelAlert query={query} sourceId={sourceId}
        openOnly={availability !== 'all'} label={availability !== 'all' ? 'Alertar sobre novas inscrições' : undefined} />}
    </div>}
    {error && <p className="notice" role="alert"><CircleAlert size={18} />{error}
      {!current && <button className="account-link" onClick={() => setRetry(value => value + 1)}>Tentar novamente</button>}</p>}
    <div className="analysis-feedback" role="status">{feedback}</div>
    {loading && <p className="source-empty" role="status">Carregando oportunidades…</p>}
    {missing.length > 0 && <details className="panel-coverage">
      <summary>{missing.length} {missing.length === 1 ? 'fonte sem cópia' : 'fontes sem cópia'}</summary>
      <p>{missing.map(source => source.name).join(', ')}. Use <strong>Atualizar minhas fontes</strong> para incluir os dados na análise.</p>
    </details>}
    {current && <>
      {!portfolio && <div className="analysis-decisions" role="group" aria-label="Filtrar pela minha decisão">
        {[['', 'Todas'], ...decisions].map(([value, label]) => <button type="button" key={value}
          aria-pressed={decision === value} onClick={() => filter(setDecision, value)}>
          {label}<span>{value ? counts[value] : Object.values(counts).reduce((sum, count) => sum + count, 0)}</span>
        </button>)}
      </div>}
      {!visible.length && !current.unavailable?.length && <p className="source-empty">{portfolio
        ? 'Marque uma oportunidade como Priorizar ou Acompanhar para adicioná-la à carteira.'
        : 'Nenhuma oportunidade para esses filtros.'}</p>}
      <ul className="analysis-list">{visible.slice(0, limit).map(({ item, source }) =>
        <AnalysisRow key={item.id} {...{ item, source, now }} review={current.reviews[item.id] ?? initialReview}
          saving={pending !== null} onSave={item.sourceIds.some(id => profileSources.has(id)) ? saveReview : undefined}
          onDetails={setDetail} portfolio={portfolio}
          monitor={current.monitors?.[item.id]} onMonitor={saveMonitor} />)}</ul>
      {portfolio && current.unavailable?.length > 0 && <details className="panel-coverage">
        <summary>{current.unavailable.length} fora do catálogo atual</summary>
        <ul>{current.unavailable.map(row => <li key={row.id}>
          <span>{row.note || 'Chamada indisponível no catálogo das suas fontes.'}</span>{' '}
          <button type="button" className="account-link" disabled={pending !== null} onClick={() => removeUnavailable(row.id)}>
            Remover da carteira
          </button>
        </li>)}</ul>
      </details>}
      {visible.length > limit && <button className="source-more" type="button" onClick={() => setLimit(value => value + pageSize)}>
        Carregar mais ({limit} de {visible.length})
      </button>}
    </>}
    {detail && <OpportunityDialog {...detail} detailPath={detailPath} onClose={() => setDetail(null)} />}
  </section>
}
