import { useEffect, useId, useRef, useState } from 'react'
import { ArrowUpRight, CalendarDays, X } from 'lucide-react'
import { displayDeadline } from '../../server/opportunities.js'
import { api } from '../api.js'

export function OpportunityDialog({ source, item, detailPath, fields = [], open, statusText, extraStatus, onClose }) {
  const dialog = useRef(null)
  const titleId = useId()
  const [additional, setAdditional] = useState(null)
  const [loading, setLoading] = useState(Boolean(detailPath))
  const [error, setError] = useState('')
  const objective = additional?.objective || item.objective
  const details = { ...item.details, ...additional?.fields }
  const publishedLinks = [...(item.links ?? []), ...(additional?.links ?? [])]
  const links = [...new Map(publishedLinks.filter(link => /^https?:\/\//i.test(link?.url) && link.label && link.url !== item.url)
    .map(link => [link.url, link])).values()]
  const detailFields = new Set([...fields, ...Object.keys(details)])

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
          <p className="opportunity-dialog-source">{source.name}{item.portalName && ' · ' + item.portalName}</p>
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
        {item.deadline && <p className="record-deadline"><CalendarDays size={17} />Prazo até {displayDeadline(item.deadline)}</p>}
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
        {links.length > 0 && <section className="opportunity-documents">
          <h3>Documentos e links da fonte</h3>
          <ul>{links.map(link => <li key={link.url}><a href={link.url} target="_blank" rel="noreferrer">{link.label}</a></li>)}</ul>
        </section>}
        {loading && <p className="opportunity-dialog-source" role="status">Consultando detalhes no portal…</p>}
        {error && <p className="opportunity-dialog-source" role="status">{error}</p>}
      </div>
      <div className="opportunity-dialog-actions">
        <a href={item.url} target="_blank" rel="noreferrer" className="opportunity-portal">Abrir no portal <ArrowUpRight size={18} /></a>
      </div>
    </div>
  </dialog>
}
