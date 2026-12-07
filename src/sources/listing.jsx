import { useId, useState } from 'react'
import { ChevronDown, CircleAlert, Search } from 'lucide-react'
import { acceptsProposal, compareDeadlines, opportunityState, opportunityStatus } from '../../server/opportunities.js'
import { OpportunityResults, useResultsPagination } from './opportunity-results.jsx'
import { SourceHeading } from './heading.jsx'
import { decisionOrder } from './opportunity-actions.jsx'

const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const quantity = new Intl.NumberFormat('pt-BR')

export function Listing({ source, catalog, loading, syncing, error, onSync, onDetails, watch, explore, title, description, fields = [], variant = 'calls', track = true }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [status, setStatus] = useState('')
  const [portalId, setPortalId] = useState('')
  const pagination = useResultsPagination()
  const { setPage } = pagination
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filtersId = useId()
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
  const openCount = track ? catalog.items.filter(item => acceptsProposal(item)).length : 0

  return <div className={'source-view source-' + variant}>
    <SourceHeading {...{ source, title, description, loading, syncing, onSync }} syncedAt={catalog.syncedAt} portals={catalog.portals} />
    {catalog.coverage && <p className="panel-coverage">{catalog.coverage}</p>}
    {catalog.syncedAt && catalog.portals?.some(portal => !portal.syncedAt) &&
      <p className="notice">Sem cópia de {catalog.portals.filter(portal => !portal.syncedAt).map(portal => portal.name).join(', ')}.</p>}
    {error && <p role="alert" className="notice"><CircleAlert size={18} />{error}{catalog.syncedAt && ' Exibindo a última cópia local.'}</p>}
    <div className="source-meta" aria-live="polite">
      <strong>{quantity.format(catalog.items.length)} {catalog.items.length === 1 ? 'oportunidade' : 'oportunidades'}</strong>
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
    {!loading && !sorted.length && <div className="source-empty">{catalog.items.length ? 'Nenhuma oportunidade para os filtros selecionados.' : catalog.syncedAt ? 'A fonte não retornou oportunidades no recorte consultado.' : 'Ainda não há uma cópia local. Use Atualizar fonte para tentar novamente.'}</div>}
    <OpportunityResults items={sorted} {...{ watch, explore, pagination }}
      onDetails={(item, presentation) => onDetails(item, { ...presentation, fields })}
      showSource={Boolean(catalog.portals?.length)} />
  </div>
}
