import { useMemo, useState } from 'react'
import { CalendarDays, ChevronRight, CircleAlert, Search } from 'lucide-react'
import { acceptsProposal, displayDeadline, deadlineDay } from '../../server/opportunities.js'
import { SourceHeading } from './heading.jsx'

const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const quantity = new Intl.NumberFormat('pt-BR')

export function Listing({ source, catalog, loading, syncing, error, onSync, onDetails, title, description, fields = [], variant = 'calls', track = true, label = 'Registros' }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [status, setStatus] = useState('')
  const [limit, setLimit] = useState(24)
  const statuses = useMemo(() => [...new Set(catalog.items.map(item => item.statusLabel))].sort((a,b) => a.localeCompare(b, 'pt-BR')), [catalog.items])
  const filtered = catalog.items.filter(item => {
    const open = acceptsProposal(item)
    const keywords = normalize(query).trim().split(/\s+/).filter(Boolean)
    const text = normalize([item.code, item.title, item.objective, ...Object.values(item.details ?? {})].flat().join(' '))
    return (filter === 'all' || open === (filter === 'open')) && (!status || status === item.statusLabel) && keywords.every(keyword => text.includes(keyword))
  })
  const visible = [...filtered].sort((a,b) => {
    if (!track) return 0
    const aOpen = acceptsProposal(a)
    const bOpen = acceptsProposal(b)
    if (aOpen !== bOpen) return aOpen ? -1 : 1
    const aDay = deadlineDay(a.deadline)
    const bDay = deadlineDay(b.deadline)
    return aOpen ? (aDay || '9999').localeCompare(bDay || '9999') : bDay.localeCompare(aDay)
  }).slice(0, limit)
  const openCount = track ? catalog.items.filter(item => acceptsProposal(item)).length : 0

  return <div className={'source-view source-' + variant}>
    <SourceHeading {...{ source, title, description, loading, syncing, onSync }} syncedAt={catalog.syncedAt} />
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
    </div>}
    {loading && <p className="source-empty" role="status">Carregando o catálogo da fonte…</p>}
    {!loading && !visible.length && <div className="source-empty">{catalog.items.length ? 'Nenhum resultado para os filtros selecionados.' : catalog.syncedAt ? 'A fonte não retornou registros no recorte consultado.' : 'Ainda não há uma cópia local. Use Atualizar fonte para tentar novamente.'}</div>}
    <ul className="record-grid">
      {visible.map(item => {
        const open = track && acceptsProposal(item)
        const statusText = track && !open && item.submissionsOpen && item.deadline ? 'Inscrições encerradas' : item.statusLabel
        return <li key={item.id}>
          <button type="button" className="record" aria-label={item.title} aria-haspopup="dialog"
            onClick={() => onDetails(item, { fields, open, statusText })}>
            <span className="record-overline">
              {item.code && <span className="code">{item.code}</span>}
              <span className={'badge ' + (open ? 'open' : 'closed')}>{statusText}</span>
            </span>
            <span className="record-title">{item.title}</span>
            {item.deadline && <span className="record-deadline"><CalendarDays size={16} />Prazo até {displayDeadline(item.deadline)}</span>}
            <span className="record-action">Ver detalhes <ChevronRight size={17} /></span>
          </button>
        </li>
      })}
    </ul>
    {filtered.length > visible.length && <button className="source-more" onClick={() => setLimit(value => value + 24)}>Carregar mais {label.toLowerCase()} ({visible.length} de {filtered.length})</button>}
  </div>
}
