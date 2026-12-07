import { ArrowUpRight, RefreshCw } from 'lucide-react'
import { FollowSource } from '../alerts.jsx'
import { SourceInfoDialog } from './info-dialog.jsx'
import { SourceLogo } from './logo.jsx'

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })

export function SourceHeading({ source, title, description, syncedAt, loading, syncing, onSync, portals }) {
  const lastSpace = source.name.lastIndexOf(' ')
  return <header className="source-heading">
    <div className="source-heading-title">
      <div className="source-heading-name">
        <h1 aria-label={source.name}>
          <SourceLogo sourceId={source.id} />
          <span>
            {lastSpace >= 0 && source.name.slice(0, lastSpace + 1)}
            <span className="source-heading-end">{source.name.slice(lastSpace + 1)}<SourceInfoDialog source={source} /></span>
          </span>
        </h1>
      </div>
      {title && <p><strong>{title}{description && ':'}</strong>{description && ` ${description}`}</p>}
    </div>
    <div className="source-actions">
      <div className="source-links">
        <div className="source-quick-actions">
          <FollowSource source={source} />
          <button type="button" className="source-sync-icon" onClick={onSync} disabled={loading || syncing}
            aria-label={syncing ? 'Atualizando fonte' : 'Atualizar fonte'} title={syncing ? 'Atualizando fonte' : 'Atualizar fonte'}>
            <RefreshCw size={17} className={syncing ? 'spinning' : undefined} aria-hidden="true" />
          </button>
        </div>
        <div className="source-portal-links">
          {(portals ?? [{ id: source.id, name: 'Portal oficial', url: source.url }]).map(portal =>
            <a key={portal.id} href={portal.url} className="backup" target="_blank" rel="noreferrer">
              <span>{portal.name}</span><ArrowUpRight size={16} aria-hidden="true" />
            </a>)}
        </div>
      </div>
      <span className="source-timestamp" role="status">
        {syncedAt ? <>Última atualização: <time dateTime={syncedAt}>{dateFormat.format(new Date(syncedAt))}</time></>
          : loading ? 'Carregando catálogo…' : 'Sem cópia local'}
      </span>
    </div>
  </header>
}
