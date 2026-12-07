import { useId, useRef, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Search } from 'lucide-react'
import { acceptsProposal, compareDeadlines, opportunityState, opportunityStatus } from '../../server/opportunities.js'
import { OpportunityResults } from './opportunity-results.jsx'
import { SourceHeading } from './heading.jsx'
import { decisionOrder } from './opportunity-actions.jsx'

const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const quantity = new Intl.NumberFormat('pt-BR')
const pageSizes = [24, 48, 96]

export function Listing({ source, catalog, loading, syncing, error, onSync, onDetails, watch, explore, title, description, fields = [], variant = 'calls', track = true, label = 'Registros' }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [status, setStatus] = useState('')
  const [portalId, setPortalId] = useState('')
  const [pageSize, setPageSize] = useState(pageSizes[0])
  const [requestedPage, setPage] = useState(1)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filtersId = useId()
  const resultsStart = useRef(null)
  const statusOf = item => track ? opportunityStatus(item) : item.statusLabel
  const statuses = [...new Set(catalog.items.map(statusOf))].sort((a,b) => a.localeCompare(b, 'pt-BR'))
  const keywords = normalize(query).trim().split(/\s+/).filter(Boolean)
  const filtered = catalog.items.filter(item => {
    if (portalId && !item.origins?.some(origin => origin.collectorId === portalId)) return false
    const open = acceptsProposal(item)
    const text = normalize([item.code, item.title, item.objective, ...Object.values(item.details ?? {})].flat().join(' '))
    return (filter === 'all' || open === (filter === 'open')) && (!status || status === statusOf(item)) && keywords.every(keyword => text.includes(keyword))
  })
  const sorted = filtered.sort((a,b) => {
    const byDecision = decisionOrder(watch.decisions?.[a.id]) - decisionOrder(watch.decisions?.[b.id])
    if (byDecision) return byDecision
    if (!track) return 0
    const aOpen = acceptsProposal(a)
    const bOpen = acceptsProposal(b)
    if (aOpen !== bOpen) return aOpen ? -1 : 1
    const aDeadline = opportunityState(a).deadline
    const bDeadline = opportunityState(b).deadline
    if (aOpen || !aDeadline || !bDeadline) return compareDeadlines(aDeadline, bDeadline)
    return compareDeadlines(bDeadline, aDeadline)
  })
  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const page = Math.min(requestedPage, totalPages)
  const offset = (page - 1) * pageSize
  const visible = sorted.slice(offset, offset + pageSize)

  function goToPage(next) {
    setPage(next)
    resultsStart.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
  const openCount = track ? catalog.items.filter(item => acceptsProposal(item)).length : 0

  return <div className={'source-view source-' + variant}>
    <SourceHeading {...{ source, title, description, loading, syncing, onSync }} syncedAt={catalog.syncedAt} portals={catalog.portals} />
    {catalog.coverage && <p className="panel-coverage">{catalog.coverage}</p>}
    {catalog.syncedAt && catalog.portals?.some(portal => !portal.syncedAt) &&
      <p className="notice">Sem cópia de {catalog.portals.filter(portal => !portal.syncedAt).map(portal => portal.name).join(', ')}.</p>}
    {error && <p role="alert" className="notice"><CircleAlert size={18} />{error}{catalog.syncedAt && ' Exibindo a última cópia local.'}</p>}
    <div className="source-meta" aria-live="polite">
      <strong>{quantity.format(catalog.items.length)} {label.toLowerCase()}</strong>
      {track && <span>{quantity.format(openCount)} com inscrições abertas</span>}
    </div>
    {catalog.items.length > 0 && <>
      <button type="button" className="update-all source-filter-toggle" aria-controls={filtersId} aria-expanded={filtersOpen}
        onClick={() => setFiltersOpen(value => !value)}>
        <Search size={17} aria-hidden="true" /> Buscar e filtrar <ChevronDown size={17} aria-hidden="true" />
      </button>
      <div className="source-controls" id={filtersId} data-expanded={filtersOpen}>
      <label className="search"><Search size={18} /><input type="search" aria-label={'Buscar em ' + source.name} placeholder="Buscar por palavra-chave" value={query} onChange={event => { setQuery(event.target.value);setPage(1) }} /></label>
      {track && <select aria-label="Disponibilidade" value={filter} onChange={event => { setFilter(event.target.value);setPage(1) }}>
        <option value="all">Todas as situações</option><option value="open">Inscrições abertas</option><option value="closed">Sem inscrições abertas</option>
      </select>}
      {statuses.length > 1 && <select aria-label="Etapa ou tipo" value={status} onChange={event => { setStatus(event.target.value);setPage(1) }}>
        <option value="">Todas as etapas ou tipos</option>{statuses.map(value => <option key={value}>{value}</option>)}
      </select>}
      {catalog.portals?.length > 1 && <select aria-label="Portal" value={portalId} onChange={event => { setPortalId(event.target.value); setPage(1) }}>
        <option value="">Todos os portais</option>{catalog.portals.map(portal => <option key={portal.id} value={portal.id}>{portal.name}</option>)}
      </select>}
      </div>
    </>}
    {loading && <p className="source-empty" role="status">Carregando o catálogo da fonte…</p>}
    {!loading && !visible.length && <div className="source-empty">{catalog.items.length ? 'Nenhum resultado para os filtros selecionados.' : catalog.syncedAt ? 'A fonte não retornou registros no recorte consultado.' : 'Ainda não há uma cópia local. Use Atualizar fonte para tentar novamente.'}</div>}
    <div className="source-results-start" ref={resultsStart}>
      <OpportunityResults items={visible} {...{ watch, explore }} onDetails={(item, presentation) => onDetails(item, { ...presentation, fields })}
        showSource={Boolean(catalog.portals?.length)} toolbar={<label className="source-page-size">
          Por página <select aria-label="Itens por página" value={pageSize} onChange={event => {
            setPageSize(Number(event.target.value))
            setPage(1)
          }}>{pageSizes.map(size => <option key={size} value={size}>{size}</option>)}</select>
        </label>} />
    </div>
    {sorted.length > 0 && <nav className="source-pagination" aria-label="Paginação de oportunidades">
      <span role="status">{quantity.format(offset + 1)}–{quantity.format(offset + visible.length)} de {quantity.format(sorted.length)}</span>
      {totalPages > 1 && <div className="source-pagination-controls">
        <button type="button" className="update-all" aria-label="Página anterior" disabled={page === 1}
          onClick={() => goToPage(page - 1)}><ChevronLeft size={18} aria-hidden="true" /></button>
        <label>Página <select aria-label="Página de resultados" value={page} onChange={event => goToPage(Number(event.target.value))}>
          {Array.from({ length: totalPages }, (_, index) => index + 1).map(number => <option key={number} value={number}>{number}</option>)}
        </select> de {totalPages}</label>
        <button type="button" className="update-all" aria-label="Próxima página" disabled={page === totalPages}
          onClick={() => goToPage(page + 1)}><ChevronRight size={18} aria-hidden="true" /></button>
      </div>}
    </nav>}
  </div>
}
