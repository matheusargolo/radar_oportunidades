import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ChevronDown, CircleAlert, Compass, Download, LayoutDashboard, LogOut, RefreshCw, UserRound } from 'lucide-react'
import { api } from './api.js'
import { clearSavedCatalogs } from './catalog-storage.js'
import { Panel } from './panel.jsx'
import { useSourceCatalogs } from './source-catalogs.js'
import { orderSources } from './source-order.js'
import { sourceViews } from './sources/index.jsx'
import { OpportunityDialog } from './sources/opportunity-dialog.jsx'
import { Brand, Login, Profile, UserManagement } from './account.jsx'
import './styles.css'
import './account.css'
import './sources/sources.css'
import './panel.css'
import './dark.css'

const empty = { items: [], syncedAt: null }
const selectedHash = () => window.location.hash.slice(1)
const radarSourceName = source => source.id === 'petrobras' ? 'Petrobras' : source.name

function SourceTab({ source, catalogs, updatingAll, explore }) {
  const [detail, setDetail] = useState(null)
  const { id } = source
  const { entries, request } = catalogs
  const entry = entries.get(id)
  const { catalog = empty, loading = !entry, syncing, error } = entry ?? {}
  const View = sourceViews[id]

  useEffect(() => {
    if (!entry || (entry.stale && !entry.loading && !entry.syncing)) {
      request(id, { explore, readSaved: !entry, collectIfMissing: !entry && !updatingAll })
    }
  }, [id, entry, explore, request, updatingAll])

  function onSync() {
    request(id, { explore, sync: true })
  }

  if (!View) {
    return <div className="source-empty"><h1>{source.name}</h1><p>A visualização desta fonte está em preparação.</p><a className="backup" href={source.url}>Visitar portal</a></div>
  }
  function onDetails(item, presentation) {
    setDetail({ item, ...presentation })
  }

  const detailPath = detail && catalog.canLoadDetails
    ? `sources/${id}/details?` + new URLSearchParams({ item: detail.item.id, ...(explore && { explore: '1' }) })
    : null

  return <>
    <View {...{ source, catalog, loading, syncing: syncing || updatingAll, error, onSync, explore, onDetails }} />
    {detail && <OpportunityDialog source={source} detailPath={detailPath} {...detail} onClose={() => setDetail(null)} />}
  </>
}

function Catalog({ catalogs, onProfile, onExplore, onManage, onLogout }) {
  const [sources, setSources] = useState(null)
  const [selectedId, setSelectedId] = useState(selectedHash)
  const [updatingAll, setUpdatingAll] = useState(false)
  const [panelRevision, setPanelRevision] = useState(0)
  const [result, setResult] = useState(null)
  const [fatal, setFatal] = useState('')
  useEffect(() => {
    const onHashChange = () => setSelectedId(selectedHash())
    window.addEventListener('hashchange', onHashChange)
    api('sources').then(setSources).catch(error => setFatal(error.message))
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])
  const active = sources?.find(source => source.id === selectedId)
  const navigationSources = sources ? orderSources(sources, radarSourceName) : []

  async function refreshAll() {
    setUpdatingAll(true)
    setResult(null)
    try {
      const state = await api('sync?summary=1', 'POST')
      const failedIds = new Set(state.failedSources.map(source => source.id))
      catalogs.invalidate(sources.filter(source => !failedIds.has(source.id)).map(source => source.id))
      setPanelRevision(value => value + 1)
      setResult({ updated: state.updated, failed: state.failedSources })
    } catch (error) {
      setResult({ error: error.message, failed: error.failedSources })
    } finally {
      setUpdatingAll(false)
    }
  }

  const actions = <>
    <a href="/api/backup" className="global-backup" title="Baixar o catálogo das minhas fontes em JSON">
      <Download size={16} aria-hidden="true" /> Exportar JSON
    </a>
    <button className="update-all" onClick={refreshAll} disabled={!sources?.length || updatingAll}><RefreshCw size={16} className={updatingAll ? 'spinning' : ''} />{updatingAll ? 'Atualizando fontes…' : 'Atualizar minhas fontes'}</button>
    <button className="update-all" onClick={onExplore}><Compass size={16} /> Explorar fontes</button>
    <button className="update-all" onClick={onProfile}><UserRound size={16} /> Preferências</button>
    {onManage && <button className="update-all" onClick={onManage}>Gestão de usuários</button>}
    <button className="global-backup sign-out" onClick={onLogout}><LogOut size={16} /> Sair</button>
  </>

  return <>
    <div className="radar-navigation">
      <header className="topbar">
        <div className="shell topbar-content">
          <Brand />
          <div className="global-actions radar-actions">
            <a href="#painel" className="panel-nav" aria-current={sources && !active ? 'page' : undefined}>
              <LayoutDashboard size={17} aria-hidden="true" /> Painel
            </a>
            <div className="radar-actions-wide">{actions}</div>
            <details className="radar-actions-menu"
              onClick={event => {
                if (event.target.closest('button:not(:disabled),a')) {
                  event.currentTarget.open = false
                  event.currentTarget.querySelector('summary').focus()
                }
              }}
              onBlur={event => {
                if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
              }}
              onKeyDown={event => {
                if (event.key === 'Escape' && event.currentTarget.open) {
                  event.currentTarget.open = false
                  event.currentTarget.querySelector('summary').focus()
                }
              }}>
              <summary className="update-all">Menu <ChevronDown size={16} aria-hidden="true" /></summary>
              <div>{actions}</div>
            </details>
          </div>
        </div>
      </header>
      {sources?.length > 0 && <div className="source-bar">
        <nav className="shell source-tabs" aria-label="Fontes de oportunidades">
          {navigationSources.map(source => <a key={source.id} href={'#' + source.id} aria-current={active?.id === source.id ? 'page' : undefined}>{radarSourceName(source)}</a>)}
          <div className="source-tab-picker">
            <label htmlFor="source-tab-picker">Fontes</label>
            <select id="source-tab-picker" value={active?.id ?? ''} onChange={event => { window.location.hash = event.target.value }}>
              <option value="" disabled>Escolher fonte</option>
              {navigationSources.map(source => <option key={source.id} value={source.id}>{radarSourceName(source)}</option>)}
            </select>
          </div>
        </nav>
      </div>}
    </div>
    <main className="shell">
      {fatal && <p role="alert" className="notice"><CircleAlert size={18} />{fatal}</p>}
      {!sources && !fatal && <p className="source-empty" role="status">Carregando fontes…</p>}
      {result && <p role="status" className={result.failed?.length || result.error ? 'notice batch-result' : 'batch-result'}>
        {result.error || `${result.updated} fontes atualizadas.`}
        {result.failed?.length > 0 && ' Falha em: ' + result.failed.map(source => source.name).join(', ') + '.'}
      </p>}
      {sources?.length === 0 && <p className="source-empty">Escolha fontes em Preferências para começar.</p>}
      {active && <SourceTab key={active.id} source={active} catalogs={catalogs} updatingAll={updatingAll} />}
      {sources?.length > 0 && !active && <Panel revision={panelRevision} />}
    </main>
  </>
}

function Explorer({ catalogs, onClose }) {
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
      {active && <SourceTab source={active} key={active.id} catalogs={catalogs} explore />}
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

function SignedIn({ user, onIdentity, onLogout }) {
  const [profile, setProfile] = useState(false)
  const [exploring, setExploring] = useState(false)
  const [managing, setManaging] = useState(false)
  const catalogs = useSourceCatalogs(user.id)
  const openManagement = user.role === 'admin' ? () => setManaging(true) : undefined

  if (managing && openManagement) return <UserManagement user={user} onClose={() => setManaging(false)} onLogout={onLogout} />
  if (exploring) return <Explorer catalogs={catalogs} onClose={() => setExploring(false)} />
  if (profile || !user.sourceIds?.length) return <Profile user={user} onClose={() => setProfile(false)} onLogout={onLogout} onExplore={() => setExploring(true)} onManage={openManagement} onIdentity={onIdentity}
    onSaved={updated => { onIdentity(updated); setProfile(false) }} />
  return <Catalog catalogs={catalogs} onProfile={() => setProfile(true)} onExplore={() => setExploring(true)} onManage={openManagement} onLogout={onLogout} />
}

function App() {
  const [user, setUser] = useState(undefined)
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

  useEffect(() => {
    if (user === null) clearSavedCatalogs()
  }, [user])

  async function logout() {
    try {
      await api('session', 'DELETE')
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
  return <SignedIn key={user.id} user={user} onIdentity={setUser} onLogout={logout} />
}

createRoot(document.getElementById('root')).render(<App />)
