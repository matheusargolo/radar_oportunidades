import { useId, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, LayoutGrid, Table2 } from 'lucide-react'
import { displayOpportunityDate, opportunityState, opportunityStatus } from '../../server/opportunities.js'
import { OpportunityActions } from './opportunity-actions.jsx'

const quantity = new Intl.NumberFormat('pt-BR')
const pageSizes = [24, 48, 96]

export function useResultsPagination() {
  const [pageSize, setPageSize] = useState(pageSizes[0])
  const [requestedPage, setPage] = useState(1)
  return { pageSize, setPageSize, requestedPage, setPage }
}

function PageNavigation({ page, totalPages, range, onChange, top }) {
  return <nav className="source-pagination" aria-label={top ? 'Paginação acima dos resultados' : 'Paginação de oportunidades'}>
    <span role={top ? 'status' : undefined}>{range}</span>
    {totalPages > 1 && <div className="source-pagination-controls">
      <button type="button" className="update-all" aria-label="Página anterior" disabled={page === 1}
        onClick={() => onChange(page - 1)}><ChevronLeft size={18} aria-hidden="true" /></button>
      <label>Página <select aria-label="Página de resultados" value={page} onChange={event => onChange(Number(event.target.value))}>
        {Array.from({ length: totalPages }, (_, index) => index + 1).map(number => <option key={number} value={number}>{number}</option>)}
      </select> de {totalPages}</label>
      <button type="button" className="update-all" aria-label="Próxima página" disabled={page === totalPages}
        onClick={() => onChange(page + 1)}><ChevronRight size={18} aria-hidden="true" /></button>
    </div>}
  </nav>
}

export function OpportunityResults({ items, now, onDetails, showSource = false, pagination, watch, explore }) {
  const [layout, setLayout] = useState('cards')
  const layoutGroup = useId()
  const resultsStart = useRef(null)
  if (!items.length) return null
  const { pageSize, setPageSize, requestedPage, setPage } = pagination
  const totalPages = Math.ceil(items.length / pageSize)
  const page = Math.min(requestedPage, totalPages)
  const offset = (page - 1) * pageSize
  const visible = items.slice(offset, offset + pageSize)
  const range = `${quantity.format(offset + 1)}–${quantity.format(offset + visible.length)} de ${quantity.format(items.length)}`

  function goFromFooter(next) {
    setPage(next)
    const header = document.querySelector('.radar-navigation')
    const stickyHeight = header && getComputedStyle(header).position === 'sticky' ? header.offsetHeight : 0
    const top = resultsStart.current.getBoundingClientRect().top + window.scrollY - stickyHeight - 12
    window.scrollTo({ top, behavior: 'instant' })
  }

  const rows = visible.map(item => {
    const state = opportunityState(item, now)
    const source = [...new Set(item.origins?.map(origin => origin.portalName
      ? origin.portalName : origin.sourceName))].join(' · ')
    return { item, source, decision: watch.decisions?.[item.id], open: state.status === 'open', statusText: opportunityStatus(item, now),
      deadline: state.deadline ? displayOpportunityDate(state.deadline) : null }
  })
  return <>
    <div className="opportunity-layout" ref={resultsStart}>
      <PageNavigation {...{ page, totalPages, range }} top onChange={setPage} />
      <div className="opportunity-layout-options">
        <label className="source-page-size">
          Por página <select aria-label="Itens por página" value={pageSize} onChange={event => {
            setPageSize(Number(event.target.value))
            setPage(1)
          }}>{pageSizes.map(size => <option key={size} value={size}>{size}</option>)}</select>
        </label>
        <div className="opportunity-layout-toggle" role="radiogroup" aria-label="Exibir oportunidades em">
          <label>
            <input type="radio" name={layoutGroup} checked={layout === 'cards'} onChange={() => setLayout('cards')} />
            <span><LayoutGrid size={16} aria-hidden="true" /> Cartões</span>
          </label>
          <label>
            <input type="radio" name={layoutGroup} checked={layout === 'table'} onChange={() => setLayout('table')} />
            <span><Table2 size={16} aria-hidden="true" /> Tabela</span>
          </label>
        </div>
      </div>
    </div>
    {layout === 'cards' ? <ul className="record-grid">
      {rows.map(({ item, source, decision, open, statusText, deadline }) => <li key={item.id} className="record" data-decision={decision}>
        <div className="record-header">
          <div>
            {showSource && source && <span className="panel-source">{source}</span>}
            <span className="record-title">{item.title}</span>
          </div>
          <OpportunityActions {...{ item, watch, explore }} />
        </div>
        <span className="record-overline">
          {item.code && <span className="code">{item.code}</span>}
          <span className={'badge ' + (open ? 'open' : 'closed')}>{statusText}</span>
        </span>
        {deadline && <span className="record-deadline"><CalendarDays size={16} />Prazo até {deadline}</span>}
        <button type="button" className="record-action" aria-label={item.title} aria-haspopup="dialog"
          onClick={() => onDetails(item, { open, statusText })}>
          Ver detalhes <ChevronRight size={17} aria-hidden="true" />
        </button>
      </li>)}
    </ul> : <div className="table-wrap opportunity-table" tabIndex={0} role="region" aria-label="Tabela de oportunidades">
      <table>
        <thead><tr><th scope="col">Oportunidade</th>{showSource && <th scope="col">Origem</th>}
          <th scope="col">Disponibilidade</th><th scope="col">Prazo</th><th scope="col">Ações</th></tr></thead>
        <tbody>{rows.map(({ item, source, decision, open, statusText, deadline }) => <tr key={item.id} data-decision={decision}>
          <td>{item.code && <span className="code">{item.code}</span>}{' '}
            <button type="button" className="account-link" aria-haspopup="dialog"
              onClick={() => onDetails(item, { open, statusText })}>{item.title}</button>
          </td>
          {showSource && <td>{source}</td>}
          <td><span className={'badge ' + (open ? 'open' : 'closed')}>{statusText}</span></td>
          <td>{deadline ?? '—'}</td>
          <td><OpportunityActions {...{ item, watch, explore }} inline /></td>
        </tr>)}</tbody>
      </table>
    </div>}
    <PageNavigation {...{ page, totalPages, range }} onChange={goFromFooter} />
  </>
}
