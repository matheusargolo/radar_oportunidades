import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CircleAlert, Compass, Download, LogOut, RefreshCw, UserRound } from 'lucide-react'
import { api } from './api.js'
import { sourceViews } from './sources/index.jsx'
import { OpportunityDialog } from './sources/opportunity-dialog.jsx'
import { Brand, Login, Profile } from './account.jsx'
import './styles.css'
import './account.css'
import './sources/sources.css'

const empty = { items: [], syncedAt: null }
const selectedHash = () => window.location.hash.slice(1)

function SourceTab({ source, revision, updatingAll, explore }) {
  const [catalog, setCatalog] = useState(empty)
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState('')
  const path = `sources/${source.id}`
  const query = explore ? '?explore=1' : ''
  const View = sourceViews[source.id]

  useEffect(() => {
    let active = true
    api(path + query).then(value => {
      if (!active) return
      if (value.syncedAt || revision || updatingAll) return value
      return api(path + '/sync' + query, 'POST')
    }).then(value => {
      if (active && value) {
        setCatalog(value)
        setError('')
      }
    }).catch(failure => active && setError(failure.message))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [path, query, revision, updatingAll])

  async function onSync() {
    setSyncing(true)
    setError('')
    try {
      setCatalog(await api(path + '/sync' + query, 'POST'))
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSyncing(false)
    }
  }

  if (!View) {
    return <div className="source-empty"><h1>{source.name}</h1><p>A visualização desta fonte está em preparação.</p><a className="backup" href={source.url}>Visitar portal</a></div>
  }
  function onDetails(item, presentation) {
    setDetail({ item, ...presentation })
  }

  const detailPath = detail && catalog.canLoadDetails
    ? path + '/details?' + new URLSearchParams({ item: detail.item.id, ...(explore && { explore: '1' }) })
    : null

  return <>
    <View {...{ source, catalog, loading, syncing: syncing || updatingAll, error, onSync, explore, onDetails }} />
    {detail && <OpportunityDialog source={source} detailPath={detailPath} {...detail} onClose={() => setDetail(null)} />}
  </>
}

function Catalog({ onProfile, onExplore, onLogout }) {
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
          <button className="update-all" onClick={onExplore}><Compass size={16} /> Explorar fontes</button>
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

function Explorer({ onClose }) {
  const [sources, setSources] = useState(null)
  const [selectedId, setSelectedId] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    api('sources?all=1').then(setSources).catch(failure => setError(failure.message))
  }, [])
  const active = sources?.find(source => source.id === selectedId)

  return <>
    <header className="topbar"><div className="shell topbar-content">
      <Brand /><button className="update-all" onClick={onClose}>Voltar</button>
    </div></header>
    <main className="shell">
      <section className="explore-controls" aria-labelledby="explore-title">
        <div><h1 id="explore-title">Explorar fontes</h1><p>Consulte uma fonte por vez. Suas preferências ficam salvas no perfil.</p></div>
        <div className="explore-picker">
          <label htmlFor="explore-source">Fonte</label>
          <select id="explore-source" value={selectedId} disabled={!sources?.length} onChange={event => setSelectedId(event.target.value)}>
            <option value="">{sources ? 'Selecione uma fonte' : 'Carregando fontes…'}</option>
            {sources?.map(source => <option value={source.id} key={source.id}>{source.name}</option>)}
          </select>
        </div>
      </section>
      {error && <p role="alert" className="notice"><CircleAlert size={18} />{error}</p>}
      {active && <SourceTab source={active} key={active.id} explore />}
    </main>
  </>
}

function accountAction() {
  const params = new URLSearchParams(selectedHash())
  for (const kind of ['redefinir', 'convite', 'confirmar-email']) {
    const token = params.get(kind)
    if (token) return { kind, token }
  }
  return null
}

function App() {
  const [user, setUser] = useState(undefined)
  const [profile, setProfile] = useState(false)
  const [exploring, setExploring] = useState(false)
  const [action, setAction] = useState(accountAction)
  const [error, setError] = useState('')

  useEffect(() => {
    const onHash = () => setAction(accountAction())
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
      setExploring(false)
      setUser(null)
    } catch (failure) { setError(failure.message) }
  }

  async function finishAccountAction() {
    if (!action) return
    window.history.replaceState(null, '', window.location.pathname)
    const { user: current } = await api('session').catch(() => ({ user: null }))
    setUser(current)
    setAction(null)
  }

  if (error) return <main className="shell"><p className="notice" role="alert">{error}</p><button className="account-link" onClick={() => window.location.reload()}>Tentar novamente</button></main>
  if (user === undefined) return <main className="shell"><p className="source-empty" role="status">Carregando acesso…</p></main>
  if (!user || action) return <Login action={action} onLogin={setUser} onBack={finishAccountAction} />
  if (exploring) return <Explorer onClose={() => setExploring(false)} />
  if (profile || !user.sourceIds?.length) return <Profile key={user.id} user={user} onClose={() => setProfile(false)} onLogout={logout} onExplore={() => setExploring(true)} onIdentity={setUser}
    onSaved={updated => { setUser(updated); setProfile(false) }} />
  return <Catalog key={user.id} onProfile={() => setProfile(true)} onExplore={() => setExploring(true)} onLogout={logout} />
}

createRoot(document.getElementById('root')).render(<App />)
