import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CircleAlert, Download, Radar, RefreshCw } from 'lucide-react'
import { api } from './api.js'
import { sourceViews } from './sources/index.jsx'
import './styles.css'
import './sources/sources.css'

const empty = { items: [], syncedAt: null }
const selectedHash = () => window.location.hash.slice(1)

function SourceTab({ source, revision, updatingAll }) {
  const [catalog, setCatalog] = useState(empty)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState('')
  const path = `sources/${source.id}`
  const View = sourceViews[source.id]

  useEffect(() => {
    let active = true
    api(path).then(value => {
      if (!active) return
      if (value.syncedAt || revision || updatingAll) return value
      return api(path + '/sync', 'POST')
    }).then(value => {
      if (active && value) {
        setCatalog(value)
        setError('')
      }
    }).catch(failure => active && setError(failure.message))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [path, revision, updatingAll])

  async function onSync() {
    setSyncing(true)
    setError('')
    try {
      setCatalog(await api(path + '/sync', 'POST'))
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSyncing(false)
    }
  }

  if (!View) {
    return <div className="source-empty"><h1>{source.name}</h1><p>A visualização desta fonte está em preparação.</p><a className="backup" href={source.url}>Visitar portal</a></div>
  }
  return <View {...{ source, catalog, loading, syncing: syncing || updatingAll, error, onSync }} />
}

function App() {
  const [sources, setSources] = useState(null)
  const [selectedId, setSelectedId] = useState(selectedHash)
  const [revision, setRevision] = useState(0)
  const [updatingAll, setUpdatingAll] = useState(false)
  const [result, setResult] = useState(null)
  const [fatal, setFatal] = useState('')
  useEffect(() => {
    const onHashChange = () => setSelectedId(selectedHash())
    window.addEventListener('hashchange', onHashChange)
    api('sources').then(setSources).catch(error => setFatal(error.message))
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])
  const active = sources?.find(source => source.id === selectedId) ?? sources?.[0]

  async function refreshAll() {
    setUpdatingAll(true)
    setResult(null)
    try {
      const state = await api('sync?summary=1', 'POST')
      setResult({ updated: state.updated, failed: state.failedSources })
    } catch (error) {
      setResult({ error: error.message, failed: error.failedSources })
    } finally {
      setRevision(value => value + 1)
      setUpdatingAll(false)
    }
  }

  return <>
    <header className="topbar">
      <div className="shell topbar-content">
        <div className="brand"><span className="brand-icon"><Radar size={22} /></span><span>Radar <strong>de Oportunidades</strong></span></div>
        <div className="global-actions">
          <a href="/api/backup" className="global-backup" aria-label="Baixar backup completo"><Download size={16} /><span>Backup</span></a>
          <button className="update-all" onClick={refreshAll} disabled={!sources?.length || updatingAll}><RefreshCw size={16} className={updatingAll ? 'spinning' : ''} />{updatingAll ? 'Atualizando fontes…' : 'Atualizar todas'}</button>
        </div>
      </div>
    </header>
    {sources?.length > 0 && <div className="source-bar">
      <div className="shell source-bar-inner">
        <nav className="source-tabs" aria-label="Fontes de oportunidades">
          {sources.map(source => <a key={source.id} href={'#' + source.id} aria-current={active.id === source.id ? 'page' : undefined}>{source.id === 'petrobras' ? 'Petrobras' : source.name}</a>)}
        </nav>
        {sources.length > 6 && <select aria-label="Ir para uma fonte" value={active.id} onChange={event => { window.location.hash = event.target.value }}>
          {sources.map(source => <option value={source.id} key={source.id}>{source.name}</option>)}
        </select>}
      </div>
    </div>}
    <main className="shell">
      {fatal && <p role="alert" className="notice"><CircleAlert size={18} />{fatal}</p>}
      {!sources && !fatal && <p className="source-empty" role="status">Carregando fontes…</p>}
      {result && <p role="status" className={result.failed?.length || result.error ? 'notice batch-result' : 'batch-result'}>
        {result.error || `${result.updated} fontes atualizadas.`}
        {result.failed?.length > 0 && ' Falha em: ' + result.failed.map(source => source.name).join(', ') + '.'}
      </p>}
      {active && <SourceTab key={active.id} source={active} revision={revision} updatingAll={updatingAll} />}
    </main>
  </>
}

createRoot(document.getElementById('root')).render(<App />)
