import { ArrowUpRight, RefreshCw } from 'lucide-react'

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })

export function SourceHeading({ source, title, description, syncedAt, loading, syncing, onSync, portals }) {
  return <header className="source-heading">
    <div><h1>{title}</h1><p>{description}</p></div>
    <div className="source-actions">
      <div className="source-links">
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
