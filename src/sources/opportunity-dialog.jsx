import { useEffect, useId, useRef, useState } from 'react'
import { ArrowUpRight, CalendarDays, X } from 'lucide-react'
import { displayOpportunityDate, opportunityState } from '../../server/opportunities.js'
import { api } from '../api.js'
import { OpportunityActions } from './opportunity-actions.jsx'

export function OpportunityDialog({ source, item, detailPath, fields = [], open, statusText, extraStatus, onClose, watch, explore }) {
  const dialog = useRef(null)
  const titleId = useId()
  const [additional, setAdditional] = useState(null)
  const [loading, setLoading] = useState(Boolean(detailPath))
  const [error, setError] = useState('')
  const objective = additional?.objective || item.objective
  const details = {
    'Órgão responsável': item.issuers,
    Modalidade: item.modalities,
    Tema: item.topics,
    'Público': item.eligibility,
    'Abrangência': item.scope,
    ...item.details,
    ...additional?.fields,
  }
  const publishedLinks = [...(item.links ?? []), ...(additional?.links ?? [])]
  const links = [...new Map(publishedLinks.filter(link => /^https?:\/\//i.test(link?.url) && link.label && link.url !== item.url)
    .map(link => [link.url, link])).values()]
  const detailFields = new Set([...fields, ...Object.keys(details)])
  const deadline = opportunityState(item).deadline
  const originNames = [...new Set(item.origins?.map(origin => origin.portalName || origin.sourceName))]

  useEffect(() => {
    dialog.current.showModal()
  }, [])

  useEffect(() => {
    if (!detailPath) return
    let active = true
    api(detailPath).then(result => { if (active) setAdditional(result.details) })
      .catch(() => { if (active) setError('Detalhes adicionais indisponíveis no portal.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [detailPath])

  return <dialog ref={dialog} className="opportunity-dialog" onClose={onClose} aria-labelledby={titleId}
    onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
    <div className="opportunity-dialog-layout">
      <header className="opportunity-dialog-heading">
        <div>
          <p className="opportunity-dialog-source">{originNames.length ? originNames.join(' · ') : source.name}</p>
          <h2 id={titleId}>{item.title}</h2>
        </div>
        <button type="button" className="opportunity-dialog-close" aria-label="Fechar detalhes" onClick={() => dialog.current.close()}>
          <X size={22} />
        </button>
      </header>
      <div className="opportunity-dialog-body" tabIndex={0}>
        <div className="record-overline">
          {item.code && <span className="code">{item.code}</span>}
          {statusText && <span className={'badge ' + (open ? 'open' : 'closed')}>{statusText}</span>}
          {extraStatus && <span className="opportunity-dialog-source">{extraStatus}</span>}
        </div>
        {deadline && <p className="record-deadline"><CalendarDays size={17} />Prazo até {displayOpportunityDate(deadline)}</p>}
        {item.participation?.conflict && <section>
          <p>As origens informam prazos diferentes. Confira o cronograma no portal oficial.</p>
          <ul>{item.origins.filter(origin => origin.reportedDeadline).map(origin =>
            <li key={origin.collectorId + '/' + origin.externalId}>{origin.portalName || origin.sourceName} · {origin.reportedDeadline}</li>)}</ul>
        </section>}
        {item.timeline?.length > 0 && !item.participation?.conflict && <section>
          <h3>Cronograma</h3>
          <dl className="opportunity-timeline">{item.timeline.map(step => <div key={step.id}>
            <dt>{step.label}{step.requires?.length ? ' · etapa condicionada' : ''}</dt>
            <dd>{[step.start, step.end].filter(Boolean).map(displayOpportunityDate).join(' — ') || 'Sem data informada'}</dd>
          </div>)}</dl>
          {item.scheduleSource && <a href={item.scheduleSource} target="_blank" rel="noreferrer">Consultar cronograma oficial</a>}
        </section>}
        {objective && <section className="opportunity-objective">
          <h3>Descrição</h3>
          <p>{objective}</p>
        </section>}
        <dl className="opportunity-fields">
          {[...detailFields].map(label => {
            const value = details[label]
            const lines = (Array.isArray(value) ? value : [value]).filter(line =>
              typeof line === 'number' || (typeof line === 'string' && line.trim()))
            if (!lines.length) return null
            return <div key={label}>
              <dt>{label}</dt>
              <dd>{Array.isArray(value) ? <ul>{lines.map((line, index) => <li key={index}>{line}</li>)}</ul> : lines[0]}</dd>
            </div>
          })}
        </dl>
        {item.funding?.length > 0 && <section className="opportunity-documents">
          <h3>Financiamento</h3>
          <ul>{item.funding.map(({ amount, currency, type }) => <li key={type}>
            {type === 'total' ? 'Orçamento total' : 'Teto por proposta'} · {currency} {Number(amount).toLocaleString('pt-BR')}
          </li>)}</ul>
        </section>}
        {links.length > 0 && <section className="opportunity-documents">
          <h3>Documentos e links da fonte</h3>
          <ul>{links.map(link => <li key={link.url}><a href={link.url} target="_blank" rel="noreferrer">{link.label}</a></li>)}</ul>
        </section>}
        {loading && <p className="opportunity-dialog-source" role="status">Consultando detalhes no portal…</p>}
        {error && <p className="opportunity-dialog-source" role="status">{error}</p>}
      </div>
      <div className="opportunity-dialog-actions">
        {watch && <OpportunityActions {...{ item, watch, explore }} />}
        <a href={item.url} target="_blank" rel="noreferrer" className="opportunity-portal">Abrir no portal <ArrowUpRight size={18} /></a>
      </div>
    </div>
  </dialog>
}
