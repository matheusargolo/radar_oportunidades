import { useState } from 'react'
import { CircleAlert, Search } from 'lucide-react'
import { acceptsProposal, compareDeadlines, opportunityState, opportunityStatus } from '../../server/opportunities.js'
import { OpportunityResults } from './opportunity-results.jsx'
import { SourceHeading } from './heading.jsx'

const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const quantity = new Intl.NumberFormat('pt-BR')

export function Listing({ source, catalog, loading, syncing, error, onSync, onDetails, title, description, fields = [], variant = 'calls', track = true, label = 'Registros' }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [status, setStatus] = useState('')
  const [portalId, setPortalId] = useState('')
  const [limit, setLimit] = useState(24)
  const statusOf = item => track ? opportunityStatus(item) : item.statusLabel
  const statuses = [...new Set(catalog.items.map(statusOf))].sort((a,b) => a.localeCompare(b, 'pt-BR'))
  const keywords = normalize(query).trim().split(/\s+/).filter(Boolean)
  const filtered = catalog.items.filter(item => {
    if (portalId && !item.origins?.some(origin => origin.collectorId === portalId)) return false
    const open = acceptsProposal(item)
    const text = normalize([item.code, item.title, item.objective, ...Object.values(item.details ?? {})].flat().join(' '))
    return (filter === 'all' || open === (filter === 'open')) && (!status || status === statusOf(item)) && keywords.every(keyword => text.includes(keyword))
  })
  const visible = [...filtered].sort((a,b) => {
    if (!track) return 0
    const aOpen = acceptsProposal(a)
    const bOpen = acceptsProposal(b)
    if (aOpen !== bOpen) return aOpen ? -1 : 1
    const aDeadline = opportunityState(a).deadline
    const bDeadline = opportunityState(b).deadline
    if (aOpen || !aDeadline || !bDeadline) return compareDeadlines(aDeadline, bDeadline)
    return compareDeadlines(bDeadline, aDeadline)
  }).slice(0, limit)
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
    {catalog.items.length > 0 && <div className="source-controls">
      <label className="search"><Search size={18} /><input type="search" aria-label={'Buscar em ' + source.name} placeholder="Buscar por palavra-chave" value={query} onChange={event => { setQuery(event.target.value);setLimit(24) }} /></label>
      {track && <select aria-label="Disponibilidade" value={filter} onChange={event => { setFilter(event.target.value);setLimit(24) }}>
        <option value="all">Todas as situações</option><option value="open">Inscrições abertas</option><option value="closed">Sem inscrições abertas</option>
      </select>}
      {statuses.length > 1 && <select aria-label="Etapa ou tipo" value={status} onChange={event => { setStatus(event.target.value);setLimit(24) }}>
        <option value="">Todas as etapas ou tipos</option>{statuses.map(value => <option key={value}>{value}</option>)}
      </select>}
      {catalog.portals?.length > 1 && <select aria-label="Portal" value={portalId} onChange={event => { setPortalId(event.target.value); setLimit(24) }}>
        <option value="">Todos os portais</option>{catalog.portals.map(portal => <option key={portal.id} value={portal.id}>{portal.name}</option>)}
      </select>}
    </div>}
    {loading && <p className="source-empty" role="status">Carregando o catálogo da fonte…</p>}
    {!loading && !visible.length && <div className="source-empty">{catalog.items.length ? 'Nenhum resultado para os filtros selecionados.' : catalog.syncedAt ? 'A fonte não retornou registros no recorte consultado.' : 'Ainda não há uma cópia local. Use Atualizar fonte para tentar novamente.'}</div>}
    <OpportunityResults items={visible} onDetails={(item, presentation) => onDetails(item, { ...presentation, fields })} showSource={Boolean(catalog.portals?.length)} />
    {filtered.length > visible.length && <button className="source-more" onClick={() => setLimit(value => value + 24)}>Carregar mais {label.toLowerCase()} ({visible.length} de {filtered.length})</button>}
  </div>
}
