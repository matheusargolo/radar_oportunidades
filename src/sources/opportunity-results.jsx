import { useId, useState } from 'react'
import { CalendarDays, ChevronRight, LayoutGrid, Table2 } from 'lucide-react'
import { displayOpportunityDate, opportunityState, opportunityStatus } from '../../server/opportunities.js'
import { OpportunityActions } from './opportunity-actions.jsx'

export function OpportunityResults({ items, now, onDetails, showSource = false, toolbar, watch, explore }) {
  const [layout, setLayout] = useState('cards')
  const layoutGroup = useId()
  if (!items.length) return null
  const rows = items.map(item => {
    const state = opportunityState(item, now)
    const source = [...new Set(item.origins?.map(origin => origin.portalName
      ? origin.portalName : origin.sourceName))].join(' · ')
    return { item, source, decision: watch.decisions?.[item.id], open: state.status === 'open', statusText: opportunityStatus(item, now),
      deadline: state.deadline ? displayOpportunityDate(state.deadline) : null }
  })
  return <>
    <div className="opportunity-layout">
      {toolbar}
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
  </>
}
