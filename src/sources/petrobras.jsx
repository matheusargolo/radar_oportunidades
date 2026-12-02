import { useEffect, useMemo, useState } from 'react'
import { ArrowDownWideNarrow, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Database, Download, Layers3, RefreshCw, Search, X } from 'lucide-react'
import { acceptsProposal, displayDeadline } from '../../server/opportunities.js'
import { SourceHeading } from './heading.jsx'

const formatNumber = new Intl.NumberFormat('pt-BR')
const textOrder = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })
const searchable = text => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const tabs = [['all', 'Todas'], ['open', 'Aceitam propostas'], ['closed', 'Não aceitam propostas']]
const orderOptions = [
  ['deadline-asc', 'Prazo crescente'], ['deadline-desc', 'Prazo decrescente'],
  ['title-asc', 'Título de A a Z'], ['title-desc', 'Título de Z a A'],
  ['code-desc', 'Código decrescente'], ['code-asc', 'Código crescente'],
]
function deadlineKey(value) {
  if (!value) return ''
  const date = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  return date ? [date[3], date[2], date[1]].join('-') : value
}

function Select({ Icon, label, value, onChange, options }) {
  return <label className="select-wrap">
    <Icon size={17} aria-hidden="true" />
    <select aria-label={label} value={value} onChange={onChange}>
      {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select>
    <ChevronDown className="select-chevron" size={15} aria-hidden="true" />
  </label>
}

export function PetrobrasView({ source, catalog, loading, syncing, error, onSync, explore, onDetails }) {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('all')
  const [status, setStatus] = useState('')
  const [portalId, setPortalId] = useState('')
  const [sort, setSort] = useState('code-desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [])

  const items = useMemo(() => catalog.items.map(item => ({
    ...item,
    open: acceptsProposal(item, now),
    text: searchable([item.code, item.title, item.objective, item.statusLabel, item.portalName, ...Object.values(item.details ?? {}).flat()].join(' ')),
  })), [catalog.items, now])
  const counts = useMemo(() => {
    const open = items.filter(item => item.open).length
    return { all: items.length, open, closed: items.length - open }
  }, [items])
  const statuses = useMemo(() => [...new Map(items.map(item => [item.statusLabel, item.statusLabel]))].sort((a, b) => textOrder.compare(a[0], b[0])), [items])
  const filtered = useMemo(() => {
    const words = searchable(query).trim().split(/\s+/).filter(Boolean)
    const [field, direction] = sort.split('-')
    return items.filter(item =>
      (tab === 'all' || item.open === (tab === 'open')) &&
      (!portalId || portalId === item.portalId) &&
      (!status || item.statusLabel === status) &&
      words.every(word => item.text.includes(word))
    ).sort((a, b) => {
      const left = field === 'deadline' ? deadlineKey(a.deadline) : a[field]
      const right = field === 'deadline' ? deadlineKey(b.deadline) : b[field]
      if (!left && right) return 1
      if (left && !right) return -1
      return textOrder.compare(left, right) * (direction === 'asc' ? 1 : -1) || textOrder.compare(a.code, b.code)
    })
  }, [items, query, sort, status, tab, portalId])

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const displayedPage = Math.min(page, pages)
  const first = (displayedPage - 1) * pageSize
  const visible = filtered.slice(first, first + pageSize)
  const missing = catalog.syncedAt && catalog.portals?.filter(portal => !portal.syncedAt)

  function filter(setter, value) {
    setter(value)
    setPage(1)
  }

  function clearFilters() {
    setQuery('')
    setStatus('')
    setPortalId('')
    setTab('all')
    setPage(1)
  }

  return <div className="source-view petrobras-view">
      <SourceHeading {...{ source, loading, syncing, onSync }} syncedAt={catalog.syncedAt} portals={catalog.portals}
        title="Oportunidades Petrobras" description="Confira em um só catálogo as chamadas do SIGITEC e do Conexões para Inovação." />

      <section className="stats" aria-label="Resumo do catálogo">
        {[[Layers3, 'all', 'Oportunidades no catálogo'], [CircleCheck, 'open', 'Aceitam propostas'], [CalendarDays, 'closed', 'Não aceitam propostas']].map(([Icon, key, label]) =>
          <button className={'stat stat-' + key} key={key} onClick={() => filter(setTab, key)} aria-pressed={tab === key}>
            <span className="stat-icon"><Icon size={21} /></span>
            <span><strong>{catalog.syncedAt ? formatNumber.format(counts[key]) : '—'}</strong><span className="stat-label">{label}</span></span>
          </button>
        )}
      </section>

      {error && <div role="alert" className="notice"><CircleAlert size={19} /><span>{error}{catalog.syncedAt && ' As cópias anteriores dos portais indisponíveis foram mantidas quando disponíveis.'}</span></div>}
      {missing?.length > 0 && <p className="source-timestamp">Sem cópia de {missing.map(portal => portal.name).join(', ')}. Use Atualizar fonte para consultar os portais.</p>}

      <section className="catalog" aria-labelledby="catalog-title">
        <div className="catalog-head">
          <h2 id="catalog-title">Catálogo de oportunidades</h2>
          {catalog.syncedAt && !explore && <a className="backup" href="/api/backup"><Download size={16} /> Baixar backup</a>}
        </div>
        <div className="tabs" role="group" aria-label="Disponibilidade para propostas">
          {tabs.map(([id, label]) => <button key={id} onClick={() => filter(setTab, id)} aria-pressed={tab === id} className={tab === id ? 'active' : ''}>{label} <span>{formatNumber.format(counts[id])}</span></button>)}
        </div>
        <div className={'filters' + (catalog.portals ? ' filters-portals' : '')}>
          <div className="search">
            <Search size={19} aria-hidden="true" />
            <input type="search" aria-label="Buscar por palavra-chave" placeholder="Buscar por título, código ou palavra-chave" value={query} onChange={event => filter(setQuery, event.target.value)} />
            {query && <button onClick={() => filter(setQuery, '')} aria-label="Limpar busca"><X size={17} /></button>}
          </div>
          {catalog.portals && <Select Icon={Layers3} label="Portal de origem" value={portalId} onChange={event => filter(setPortalId, event.target.value)}
            options={[[ '', 'Todos os portais' ], ...catalog.portals.map(portal => [portal.id, portal.name])]} />}
          <Select Icon={Layers3} label="Status oficial" value={status} onChange={event => filter(setStatus, event.target.value)} options={[[ '', 'Todos os status' ], ...statuses]} />
          <Select Icon={ArrowDownWideNarrow} label="Ordenação" value={sort} onChange={event => filter(setSort, event.target.value)} options={orderOptions} />
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th scope="col">Código</th><th scope="col">Oportunidade</th><th scope="col">Prazo de envio</th><th scope="col">Propostas</th></tr></thead>
            <tbody>
              {visible.map(item => <tr key={item.id}>
                <td><span className="code">{item.code || '—'}</span></td>
                <td><button type="button" className="opportunity" aria-haspopup="dialog" onClick={() => onDetails(item, {
                  open: item.open,
                  statusText: item.open ? 'Aceita propostas' : 'Não aceita propostas',
                  extraStatus: item.submissionsOpen && !item.open ? 'Prazo encerrado' : item.statusLabel,
                })}>{item.title}</button>{item.portalName && <span className="status-detail">{item.portalName}</span>}</td>
                <td className="deadline">{displayDeadline(item.deadline)}</td>
                <td><span className={'badge ' + (item.open ? 'open' : 'closed')} title={item.statusLabel}><i />{item.open ? 'Aceita propostas' : 'Não aceita propostas'}</span><span className="status-detail">{item.submissionsOpen && !item.open ? 'Prazo encerrado' : item.statusLabel}</span></td>
              </tr>)}
              {!visible.length && <tr><td colSpan={4}><div className="empty" aria-live="polite">
                {loading ? <><RefreshCw className="spinning" size={28} /><strong>Carregando oportunidades</strong><p>Na primeira visita, o Radar consulta este portal.</p></> : catalog.syncedAt ? <><Search size={28} /><strong>Nenhuma oportunidade encontrada</strong><p>Tente outros termos ou limpe os filtros.</p><button className="backup" onClick={clearFilters}>Limpar filtros</button></> : <><Database size={28} /><strong>Catálogo indisponível</strong><p>Use Atualizar fonte para consultar esta fonte.</p></>}
              </div></td></tr>}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <span aria-live="polite">{filtered.length ? <>{formatNumber.format(first + 1)}–{formatNumber.format(first + visible.length)} de {formatNumber.format(filtered.length)} oportunidades</> : '0 oportunidades'}</span>
          <div className="page-actions">
            <label className="page-size">Por página <select value={pageSize} onChange={event => filter(setPageSize, Number(event.target.value))}>{[10, 25, 50].map(size => <option key={size}>{size}</option>)}</select></label>
            <button aria-label="Página anterior" disabled={displayedPage <= 1} onClick={() => setPage(displayedPage - 1)}><ChevronLeft size={18} /></button>
            <span className="page-count" aria-label={`Página ${displayedPage} de ${pages}`}>{displayedPage} / {pages}</span>
            <button aria-label="Próxima página" disabled={displayedPage >= pages} onClick={() => setPage(displayedPage + 1)}><ChevronRight size={18} /></button>
          </div>
        </div>
      </section>
  </div>
}
