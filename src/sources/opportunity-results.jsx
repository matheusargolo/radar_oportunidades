import { useState } from 'react'
import { CalendarDays, ChevronRight } from 'lucide-react'
import { displayOpportunityDate, opportunityState, opportunityStatus } from '../../server/opportunities.js'

export function OpportunityResults({ items, now, onDetails, showSource = false }) {
  const [layout, setLayout] = useState('cards')
  if (!items.length) return null
  const rows = items.map(item => {
    const state = opportunityState(item, now)
    const source = [...new Set(item.origins?.map(origin => origin.portalName
      ? origin.portalName : origin.sourceName))].join(' · ')
    return { item, source, open: state.status === 'open', statusText: opportunityStatus(item, now),
      deadline: state.deadline ? displayOpportunityDate(state.deadline) : null }
  })
  return <>
    <div className="opportunity-layout">
      <label>Exibir em <select value={layout} onChange={event => setLayout(event.target.value)}>
        <option value="cards">Cartões</option><option value="table">Tabela</option>
      </select></label>
    </div>
    {layout === 'cards' ? <ul className="record-grid">
      {rows.map(({ item, source, open, statusText, deadline }) => <li key={item.id}>
        <button type="button" className="record" aria-label={item.title} aria-haspopup="dialog"
          onClick={() => onDetails(item, { open, statusText })}>
          {showSource && source && <span className="panel-source">{source}</span>}
          <span className="record-title">{item.title}</span>
          <span className="record-overline">
            {item.code && <span className="code">{item.code}</span>}
            <span className={'badge ' + (open ? 'open' : 'closed')}>{statusText}</span>
          </span>
          {deadline && <span className="record-deadline"><CalendarDays size={16} />Prazo até {deadline}</span>}
          <span className="record-action">Ver detalhes <ChevronRight size={17} /></span>
        </button>
      </li>)}
    </ul> : <div className="table-wrap opportunity-table" tabIndex={0} role="region" aria-label="Tabela de oportunidades">
      <table>
        <thead><tr><th scope="col">Oportunidade</th>{showSource && <th scope="col">Origem</th>}
          <th scope="col">Disponibilidade</th><th scope="col">Prazo</th></tr></thead>
        <tbody>{rows.map(({ item, source, open, statusText, deadline }) => <tr key={item.id}>
          <td>{item.code && <span className="code">{item.code}</span>}{' '}
            <button type="button" className="account-link" aria-haspopup="dialog"
              onClick={() => onDetails(item, { open, statusText })}>{item.title}</button>
          </td>
          {showSource && <td>{source}</td>}
          <td><span className={'badge ' + (open ? 'open' : 'closed')}>{statusText}</span></td>
          <td>{deadline ?? '—'}</td>
        </tr>)}</tbody>
      </table>
    </div>}
  </>
}
