import { useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpRight, Info, X } from 'lucide-react'
import { sourceInformation } from './info.js'
import { SourceLogo } from './logo.jsx'

export function SourceInfoDialog({ source }) {
  const dialog = useRef(null)
  const titleId = useId()
  const descriptionId = useId()
  const information = sourceInformation[source.id]
  if (!information) return null
  const [description, url] = information

  return <>
    <button type="button" className="source-info-button" aria-haspopup="dialog"
      aria-label={`Informações sobre ${source.name}`} title="Sobre a fonte"
      onClick={() => dialog.current.showModal()}>
      <Info size={19} aria-hidden="true" />
    </button>
    {createPortal(<dialog ref={dialog} className="opportunity-dialog source-info-dialog"
      aria-labelledby={titleId} aria-describedby={descriptionId}
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
      <div className="opportunity-dialog-layout">
        <header className="opportunity-dialog-heading">
          <div>
            <p className="opportunity-dialog-source">Sobre a fonte</p>
            <h2 id={titleId} className="source-info-title"><SourceLogo sourceId={source.id} /><span>{source.name}</span></h2>
          </div>
          <button type="button" className="opportunity-dialog-close" aria-label="Fechar informações"
            onClick={() => dialog.current.close()}><X size={21} aria-hidden="true" /></button>
        </header>
        <div className="opportunity-dialog-body">
          <p id={descriptionId}>{description}</p>
        </div>
        <div className="opportunity-dialog-actions">
          <a className="opportunity-portal" href={url} target="_blank" rel="noreferrer">
            Site oficial <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
      </div>
    </dialog>, document.body)}
  </>
}
