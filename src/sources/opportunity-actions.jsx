import { useEffect, useRef, useState } from 'react'
import { Bookmark, ChevronDown, Star, X } from 'lucide-react'
import { api } from '../api.js'

export const reviewActions = [['prioritize', 'Priorizar', Star], ['watch', 'Acompanhar', Bookmark], ['dismiss', 'Descartar', X]]
const reviewOrder = { prioritize: 0, watch: 1, dismiss: 3 }

export const decisionOrder = decision => reviewOrder[decision] ?? 2

export function useOpportunityActions(analysis, revision) {
  const [decisions, setDecisions] = useState(null)
  const [actions, setActions] = useState({})
  const pending = useRef(new Set())
  const savedSinceLoad = useRef(null)

  useEffect(() => {
    const saved = {}
    savedSinceLoad.current = saved
    let active = true
    api('analysis/reviews').then(result => {
      if (active) setDecisions({ ...result.decisions, ...saved })
    }).catch(() => {
      if (active) setDecisions(previous => previous ?? {})
    })
    return () => { active = false }
  }, [analysis, revision])

  async function saveDecision(item, explore, selectedDecision) {
    const { id, sourceId } = item
    if (pending.current.has(id)) return
    pending.current.add(id)
    setActions(previous => ({ ...previous, [id]: { pending: true } }))
    try {
      const params = new URLSearchParams({ source: sourceId, ...(explore && { explore: '1' }) })
      const path = 'analysis/reviews/' + id + '?' + params
      const review = await api(path, 'PATCH', { decision: selectedDecision })
      const decision = review.decision === 'review' ? undefined : review.decision
      if (savedSinceLoad.current) savedSinceLoad.current[id] = decision
      setDecisions(previous => ({ ...previous, [id]: decision }))
      setActions(previous => {
        const next = { ...previous }
        delete next[id]
        return next
      })
      return review
    } catch (error) {
      setActions(previous => ({ ...previous, [id]: { error: error.message } }))
    } finally {
      pending.current.delete(id)
    }
  }

  return { decisions, actions, saveDecision }
}

export function OpportunityActions({ item, watch, explore, inline = false }) {
  const decision = watch.decisions?.[item.id]
  const { pending, error } = watch.actions[item.id] ?? {}
  const unavailable = pending || watch.decisions === null
  const label = 'Ações · ' + item.title
  const feedback = decision === 'watch' ? 'Na carteira de oportunidades acompanhadas.'
    : decision === 'prioritize' ? 'Oportunidade priorizada.' : decision === 'dismiss' ? 'Oportunidade descartada.' : ''

  const options = reviewActions.map(([value, name, Icon]) => <button key={value} type="button"
    data-action={value} aria-pressed={decision === value} disabled={unavailable}
    title={inline ? name : undefined} aria-label={inline ? name + ' · ' + item.title : undefined}
    onClick={event => {
      const dropdown = event.currentTarget.closest('details.opportunity-actions')
      if (dropdown) {
        dropdown.open = false
        dropdown.querySelector('summary').focus()
      }
      void watch.saveDecision(item, explore, decision === value ? 'review' : value)
    }}>
    <Icon className="opportunity-action-icon" size={18} aria-hidden="true"
      fill={decision === value && value !== 'dismiss' ? 'currentColor' : 'none'} />
    {!inline && name}
  </button>)

  return <div className="opportunity-action-set">
    {inline ? <div className="opportunity-actions-inline" role="group" aria-label={label}>{options}</div>
      : <details className="opportunity-actions"
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
        }} onKeyDown={event => {
          if (event.key === 'Escape' && event.currentTarget.open) {
            event.preventDefault()
            event.stopPropagation()
            event.currentTarget.open = false
            event.currentTarget.querySelector('summary').focus()
          }
        }}>
        <summary className="opportunity-actions-trigger" title="Ações" aria-label={label}>
          <ChevronDown size={18} aria-hidden="true" />
        </summary>
        <div className="opportunity-actions-options">{options}</div>
      </details>}
    {error && <small role="alert">{error}</small>}
    <span className="sr-only" role="status">{feedback}</span>
  </div>
}
