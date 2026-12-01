import { ArrowUpRight, RefreshCw } from 'lucide-react'

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })

export function SourceHeading({ source, title, description, syncedAt, loading, syncing, onSync }) {
  return <header className="source-heading">
    <div><h1>{title}</h1><p>{description}</p></div>
    <div className="source-actions">
      <div className="source-links">
        <a href={source.url} className="backup" target="_blank" rel="noreferrer">Portal oficial <ArrowUpRight size={16} /></a>
        <button onClick={onSync} className="source-refresh" disabled={loading || syncing}>
          <RefreshCw size={17} className={loading || syncing ? 'spinning' : ''} />{syncing ? 'Atualizando…' : 'Atualizar fonte'}
        </button>
      </div>
      <span className="source-timestamp" aria-live="polite">
        {syncedAt ? 'Atualizado em ' + dateFormat.format(new Date(syncedAt)) : loading ? 'Carregando catálogo…' : 'Sem cópia local'}
      </span>
    </div>
  </header>
}
