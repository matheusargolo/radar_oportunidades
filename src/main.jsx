import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BookOpen, ChevronDown, CircleAlert, ClipboardList, Compass, Download, LayoutDashboard, LibraryBig, LogOut, RefreshCw, Search, Settings, UserRound, UsersRound, X } from 'lucide-react'
import { api } from './api.js'
import { clearSavedCatalogs } from './catalog-storage.js'
import { Panel } from './panel.jsx'
import { Tutorial } from './tutorial.jsx'
import { Analysis } from './analysis.jsx'
import { FollowSource } from './alerts.jsx'
import { useSourceCatalogs } from './source-catalogs.js'
import { orderSources } from './source-order.js'
import { sourceViews } from './sources/index.jsx'
import { OpportunityDialog } from './sources/opportunity-dialog.jsx'
import { Brand, Login, Profile, UserManagement } from './account.jsx'
import './styles.css'
import './account.css'
import './sources/sources.css'
import './panel.css'
import './analysis.css'
import './dark.css'

const empty = { items: [], syncedAt: null }
const selectedHash = () => window.location.hash.slice(1)

function SourceTab({ source, catalogs, updatingAll, explore }) {
  const [detail, setDetail] = useState(null)
  const { id } = source
  const { entries, request } = catalogs
  const entry = entries.get(id)
  const { catalog = empty, loading = !entry, syncing, error } = entry ?? {}
  const View = sourceViews[id]

  useEffect(() => {
    request(id, { explore, readSaved: true, collectIfMissing: !updatingAll })
  }, [id, explore, request])

  useEffect(() => {
    if (entry?.stale && !entry.loading && !entry.syncing) request(id, { explore })
  }, [id, entry, explore, request])

  function onSync() {
    request(id, { explore, sync: true })
  }

  if (!View) {
    return <div className="source-empty"><h1>{source.name}</h1><p>A visualização desta fonte está em preparação.</p><FollowSource source={source} /><a className="backup" href={source.url}>Visitar portal</a></div>
  }
  function onDetails(item, presentation) {
    setDetail({ item, ...presentation })
  }

  const detailPath = detail?.item.detailOrigin
    ? `sources/${id}/details?` + new URLSearchParams({ item: detail.item.detailOrigin.legacyId, ...(explore && { explore: '1' }) })
    : null

  return <>
    <View {...{ source, catalog, loading, syncing: syncing || updatingAll, error, onSync, explore, onDetails }} />
    {detail && <OpportunityDialog source={source} detailPath={detailPath} {...detail} onClose={() => setDetail(null)} />}
  </>
}

function closeProfileMenu(menu) {
  menu.open = false
  menu.querySelector('summary').focus()
}

function MobileSources({ sources, activeId, dialog }) {
  const [query, setQuery] = useState('')
  const normalize = text => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  const visible = sources.filter(source => normalize(source.name).includes(normalize(query.trim())))

  return <dialog className="mobile-source-dialog" ref={dialog} aria-labelledby="mobile-source-title"
    onClose={() => setQuery('')} onClick={event => {
      if (event.target === event.currentTarget) dialog.current.close()
    }}>
    <div className="mobile-source-sheet">
      <header>
        <h2 id="mobile-source-title">Minhas fontes</h2>
        <button type="button" aria-label="Fechar fontes" onClick={() => dialog.current.close()}><X size={21} aria-hidden="true" /></button>
      </header>
      <label className="search">
        <Search size={18} aria-hidden="true" />
        <input type="search" aria-label="Buscar fontes" placeholder="Buscar por nome" value={query}
          onChange={event => setQuery(event.target.value)} />
      </label>
      <ul>
        {visible.map(({ id, name }) => <li key={id}>
          <a href={'#' + id} aria-current={activeId === id ? 'page' : undefined} onClick={() => dialog.current.close()}>{name}</a>
        </li>)}
        {visible.length === 0 && <li><p role="status">Nenhuma fonte encontrada.</p></li>}
      </ul>
    </div>
  </dialog>
}

function Catalog({ user, catalogs, onProfile, onExplore, onManage, onLogout }) {
  const [sources, setSources] = useState(null)
  const [selectedId, setSelectedId] = useState(selectedHash)
  const [updatingAll, setUpdatingAll] = useState(false)
  const [panelRevision, setPanelRevision] = useState(0)
  const [result, setResult] = useState(null)
  const [fatal, setFatal] = useState('')
  const profileMenu = useRef(null)
  const sourceDialog = useRef(null)
  useEffect(() => {
    const onHashChange = () => {
      setSelectedId(selectedHash())
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    window.addEventListener('hashchange', onHashChange)
    api('sources').then(setSources).catch(error => setFatal(error.message))
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])
  useEffect(() => {
    function closeOutside(event) {
      const menu = profileMenu.current
      if (menu?.open && !menu.contains(event.target)) menu.open = false
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [])
  const active = sources?.find(source => source.id === (selectedId === 'conexoes' ? 'petrobras' : selectedId))
  const [section, analysisParams = ''] = selectedId.split('?')
  const analysis = section === 'analises'
  const navigationSources = sources ? orderSources(sources) : []

  async function refreshAll() {
    setUpdatingAll(true)
    setResult(null)
    try {
      const state = await api('sync?summary=1', 'POST')
      catalogs.invalidate(state.updatedSourceIds)
      setPanelRevision(value => value + 1)
      setResult({ updated: state.updated, failed: state.failedSources })
    } catch (error) {
      setResult({ error: error.message, failed: error.failedSources })
    } finally {
      setUpdatingAll(false)
    }
  }

  const actions = <>
    <button className="global-backup" onClick={onExplore}><Compass size={17} aria-hidden="true" /> Explorar fontes</button>
    <button className="global-backup" onClick={refreshAll} disabled={!sources?.length || updatingAll}>
      <RefreshCw size={16} aria-hidden="true" className={updatingAll ? 'spinning' : ''} />
      {updatingAll ? 'Atualizando fontes…' : 'Atualizar minhas fontes'}
    </button>
    <a href="/api/backup" className="global-backup" title="Baixar o catálogo das minhas fontes em JSON">
      <Download size={16} aria-hidden="true" /> Exportar JSON
    </a>
  </>

  const panelLink = <a href="#painel" className="panel-nav" aria-current={!active && !analysis ? 'page' : undefined}>
    <LayoutDashboard size={19} aria-hidden="true" /> Painel
  </a>
  const analysisLink = <a href="#analises" className="panel-nav" aria-current={analysis ? 'page' : undefined}>
    <ClipboardList size={19} aria-hidden="true" /> Análises
  </a>
  const tutorialLink = <a href="#tutorial" className="panel-nav"><BookOpen size={19} aria-hidden="true" /> Tutorial</a>

  return <>
    <div className="radar-navigation">
      <header className="topbar">
        <div className="radar-header radar-nav-width">
          <Brand />
          <nav className="radar-actions" aria-label="Ações do Radar">
            {panelLink}
            {analysisLink}
            {tutorialLink}
            <div className="radar-actions-wide">{actions}</div>
          </nav>
          <details className="radar-profile" ref={profileMenu}
            onClick={event => {
              if (event.target.closest('button:not(:disabled),a')) closeProfileMenu(event.currentTarget)
            }}
            onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
            }}
            onKeyDown={event => {
              if (event.key === 'Escape' && event.currentTarget.open) closeProfileMenu(event.currentTarget)
            }}>
            <summary aria-label="Menu do perfil" title={user.name}>
              <span className="radar-profile-icon"><UserRound size={17} aria-hidden="true" /></span>
              <span className="radar-profile-name">{user.name}</span>
              <ChevronDown className="radar-profile-chevron" size={15} aria-hidden="true" />
            </summary>
            <div className="radar-profile-menu">
              <p className="radar-profile-menu-name">{user.name}</p>
              <div className="radar-actions-compact" role="group" aria-label="Ações do Radar">{actions}</div>
              <button className="global-backup" onClick={onProfile}><Settings size={17} aria-hidden="true" /> Preferências</button>
              {onManage && <button className="global-backup" onClick={onManage}><UsersRound size={17} aria-hidden="true" /> Gestão de usuários</button>}
              <button className="global-backup radar-signout" onClick={onLogout}><LogOut size={17} aria-hidden="true" /> Sair</button>
            </div>
          </details>
        </div>
      </header>
      {sources?.length > 0 && <div className="source-bar">
        <nav className="radar-nav-width source-tabs" aria-label="Fontes de oportunidades">
          {navigationSources.map(source => <a key={source.id} href={'#' + source.id} aria-current={active?.id === source.id ? 'page' : undefined}>{source.name}</a>)}
          <div className="source-tab-picker">
            <label htmlFor="source-tab-picker">Fontes</label>
            <select id="source-tab-picker" value={active?.id ?? ''} onChange={event => { window.location.hash = event.target.value }}>
              <option value="" disabled>Escolher fonte</option>
              {navigationSources.map(source => <option key={source.id} value={source.id}>{source.name}</option>)}
            </select>
          </div>
        </nav>
      </div>}
    </div>
    <nav className="radar-mobile-nav" aria-label="Navegação principal">
      {panelLink}
      <button type="button" className="panel-nav" disabled={!navigationSources.length}
        aria-haspopup="dialog" aria-current={active ? 'page' : undefined} onClick={() => sourceDialog.current.showModal()}>
        <LibraryBig size={19} aria-hidden="true" /> Fontes
      </button>
      {analysisLink}
      {tutorialLink}
    </nav>
    <MobileSources sources={navigationSources} activeId={active?.id} dialog={sourceDialog} />
    <main className="shell radar-catalog-content">
      {fatal && <p role="alert" className="notice"><CircleAlert size={18} />{fatal}</p>}
      {!sources && !fatal && <p className="source-empty" role="status">Carregando fontes…</p>}
      {result && <p role="status" className={result.failed?.length || result.error ? 'notice batch-result' : 'batch-result'}>
        {result.error || `${result.updated} fontes atualizadas.`}
        {result.failed?.length > 0 && ' Falha em: ' + result.failed.map(source => source.name).join(', ') + '.'}
      </p>}
      {sources?.length === 0 && <p className="source-empty">Escolha fontes em Preferências para começar.</p>}
      {active && <SourceTab key={active.id} source={active} catalogs={catalogs} updatingAll={updatingAll} />}
      {sources?.length > 0 && analysis && <Analysis key={analysisParams} batchId={new URLSearchParams(analysisParams).get('lote')}
        revision={panelRevision} sources={navigationSources} />}
      {sources?.length > 0 && !active && !analysis && <Panel revision={panelRevision} />}
    </main>
  </>
}

function Explorer({ catalogs, onClose }) {
  const [sources, setSources] = useState(null)
  const [selectedId, setSelectedId] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    api('sources?all=1').then(items => setSources(orderSources(items))).catch(failure => setError(failure.message))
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

function accountAction(hash) {
  const params = new URLSearchParams(hash)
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
  return <Catalog user={user} catalogs={catalogs} onProfile={() => setProfile(true)} onExplore={() => setExploring(true)} onManage={openManagement} onLogout={onLogout} />
}

function App() {
  const [user, setUser] = useState(undefined)
  const [hash, setHash] = useState(selectedHash)
  const action = accountAction(hash)
  const [error, setError] = useState('')

  useEffect(() => {
    const onHash = () => setHash(selectedHash())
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
    setHash(selectedHash())
  }

  if (hash === 'tutorial' || hash.startsWith('tutorial/')) return <Tutorial signedIn={Boolean(user)} hash={hash} />
  if (error) return <main className="shell"><p className="notice" role="alert">{error}</p><button className="account-link" onClick={() => window.location.reload()}>Tentar novamente</button></main>
  if (user === undefined) return <main className="shell"><p className="source-empty" role="status">Carregando acesso…</p></main>
  if (!user || action) return <Login action={action} onLogin={setUser} onBack={finishAccountAction} />
  return <SignedIn key={user.id} user={user} onIdentity={setUser} onLogout={logout} />
}

createRoot(document.getElementById('root')).render(<App />)
