import { deadlineDay, opportunityState } from '../server/opportunities.js'
import { reviewActions } from './sources/opportunity-actions.jsx'

const levels = [['high', 'Alto'], ['medium', 'Médio'], ['low', 'Baixo']]
const statuses = reviewActions.slice(0, 2)
const dayMs = 86_400_000

function daysUntil(item, now) {
  const deadline = deadlineDay(opportunityState(item, now).deadline)
  if (!deadline) return null
  return (Date.parse(deadline) - Date.parse(deadlineDay(now.toISOString()))) / dayMs
}

function deadlineLabel(days) {
  if (days === null) return 'Sem prazo informado'
  if (days < 0) return 'Prazo passado'
  if (days === 0) return 'Prazo hoje'
  return days === 1 ? 'Falta 1 dia' : `Faltam ${days} dias`
}

export function DecisionMatrix({ catalog, reviews, now, onDetails }) {
  const sources = new Map(catalog.sources.map(source => [source.id, source]))
  const cells = new Map()
  const unestimated = []
  for (const item of catalog.items) {
    const review = reviews[item.id]
    if (!review || !statuses.some(([decision]) => decision === review.decision)) continue
    const entry = { item, days: daysUntil(item, now) }
    if (!levels.some(([effort]) => effort === review.effort)) {
      unestimated.push(entry)
      continue
    }
    const key = review.decision + ':' + review.effort
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key).push(entry)
  }

  function open(item) {
    onDetails({ item, source: sources.get(item.sourceId) })
  }

  function points(decision, effort) {
    const entries = cells.get(decision + ':' + effort) ?? []
    const order = days => days === null ? Infinity : days < 0 ? Number.MAX_SAFE_INTEGER : days
    return entries.sort((a, b) => order(a.days) - order(b.days) || a.item.title.localeCompare(b.item.title, 'pt-BR'))
      .map(({ item, days }) => {
        const label = item.title + ' · ' + deadlineLabel(days)
        return <li key={item.id}><button type="button" className="matrix-point" aria-label={label}
          aria-haspopup="dialog" title={label} onClick={() => open(item)} /></li>
      })
  }

  return <section className="decision-matrix" aria-labelledby="decision-matrix-title">
    <h2 id="decision-matrix-title">Gráfico de decisão</h2>
    <table className="matrix-grid">
      <colgroup><col className="matrix-label-column" /><col span={3} /></colgroup>
      <thead><tr><td aria-hidden="true" />{levels.map(([id, label]) => <th key={id} scope="col">{label}</th>)}</tr></thead>
      <tbody>{statuses.map(([decision, label]) => <tr key={decision} data-decision={decision}>
        <th scope="row"><span>{label}</span></th>
        {levels.map(([effort, name]) => <td key={effort}>
          <div className="matrix-cell"><ol aria-label={label + ' · esforço ' + name.toLowerCase()}>{points(decision, effort)}</ol></div>
        </td>)}
      </tr>)}</tbody>
    </table>
    {cells.size === 0 && <p className="source-empty">Atribua um esforço às oportunidades priorizadas ou acompanhadas para vê-las no gráfico.</p>}
    {unestimated.length > 0 && <details className="panel-coverage">
      <summary>Sem esforço estimado ({unestimated.length})</summary>
      <ul>{unestimated.map(({ item }) => <li key={item.id}><button type="button" className="account-link"
        aria-haspopup="dialog" onClick={() => open(item)}>{item.title}</button></li>)}</ul>
    </details>}
  </section>
}
