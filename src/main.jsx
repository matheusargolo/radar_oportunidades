import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CircleAlert, Download, LogOut, RefreshCw, UserRound } from 'lucide-react'
import { api } from './api.js'
import { sourceViews } from './sources/index.jsx'
import { Brand, Login, Profile } from './account.jsx'
import './styles.css'
import './account.css'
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

function Catalog({ onProfile, onLogout }) {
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
        <Brand />
        <div className="global-actions">
          <a href="/api/backup" className="global-backup" aria-label="Baixar backup das minhas fontes"><Download size={16} /><span>Backup</span></a>
          <button className="update-all" onClick={refreshAll} disabled={!sources?.length || updatingAll}><RefreshCw size={16} className={updatingAll ? 'spinning' : ''} />{updatingAll ? 'Atualizando fontes…' : 'Atualizar minhas fontes'}</button>
          <button className="update-all" onClick={onProfile}><UserRound size={16} /> Meu perfil</button>
          <button className="global-backup sign-out" onClick={onLogout}><LogOut size={16} /> Sair</button>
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
      {sources?.length === 0 && <p className="source-empty">Escolha fontes em Meu perfil para começar.</p>}
      {active && <SourceTab key={active.id} source={active} revision={revision} updatingAll={updatingAll} />}
    </main>
  </>
}

const recoveryToken = () => new URLSearchParams(window.location.hash.slice(1)).get('redefinir')

function App() {
  const [user, setUser] = useState(undefined)
  const [profile, setProfile] = useState(false)
  const [token, setToken] = useState(recoveryToken)
  const [error, setError] = useState('')

  useEffect(() => {
    const onHash = () => setToken(recoveryToken())
    const onExpired = () => setUser(null)
    window.addEventListener('hashchange', onHash)
    window.addEventListener('radar-session-ended', onExpired)
    api('session').then(data => setUser(data.user)).catch(failure => setError(failure.message))
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('radar-session-ended', onExpired)
    }
  }, [])

  async function logout() {
    try {
      await api('session', 'DELETE')
      setProfile(false)
      setUser(null)
    } catch (failure) { setError(failure.message) }
  }

  function finishReset() {
    if (token) window.history.replaceState(null, '', window.location.pathname)
    setToken(null)
    if (token) api('session').then(data => setUser(data.user)).catch(() => setUser(null))
  }

  if (error) return <main className="shell"><p className="notice" role="alert">{error}</p><button className="account-link" onClick={() => window.location.reload()}>Tentar novamente</button></main>
  if (user === undefined) return <main className="shell"><p className="source-empty" role="status">Carregando acesso…</p></main>
  if (!user || token) return <Login token={token} onLogin={setUser} onBack={finishReset} />
  if (profile || !user.sourceIds?.length) return <Profile key={user.id} user={user} onClose={() => setProfile(false)} onLogout={logout}
    onSaved={updated => { setUser(updated); setProfile(false) }} />
  return <Catalog key={user.id} onProfile={() => setProfile(true)} onLogout={logout} />
}

createRoot(document.getElementById('root')).render(<App />)
