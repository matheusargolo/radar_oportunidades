import { ArrowUpRight, RefreshCw } from 'lucide-react'
import { FollowSource } from '../alerts.jsx'
import { SourceInfoDialog } from './info-dialog.jsx'
import { SourceLogo } from './logo.jsx'

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })

export function SourceHeading({ source, title, description, syncedAt, loading, syncing, onSync, portals }) {
  return <header className="source-heading">
    <div className="source-heading-title">
      <div className="source-heading-name">
        <h1><SourceLogo sourceId={source.id} /><span>{source.name}</span></h1>
        <SourceInfoDialog source={source} />
      </div>
      {title && <p><strong>{title}{description && ':'}</strong>{description && ` ${description}`}</p>}
    </div>
    <div className="source-actions">
      <div className="source-links">
        <FollowSource source={source} />
        {(portals ?? [{ id: source.id, name: 'Portal oficial', url: source.url }]).map(portal =>
          <a key={portal.id} href={portal.url} className="backup" target="_blank" rel="noreferrer">{portal.name} <ArrowUpRight size={16} /></a>)}
      </div>
      <div className="source-update">
        <span className="source-timestamp" aria-live="polite">
          {syncedAt ? (portals ? 'Atualização mais recente em ' : 'Atualizado em ') + dateFormat.format(new Date(syncedAt)) : loading ? 'Carregando catálogo…' : 'Sem cópia local'}
        </span>
        <button onClick={onSync} className="source-refresh" disabled={loading || syncing}>
          <RefreshCw size={17} className={loading || syncing ? 'spinning' : ''} />{syncing ? 'Atualizando…' : 'Atualizar fonte'}
        </button>
      </div>
    </div>
  </header>
}
