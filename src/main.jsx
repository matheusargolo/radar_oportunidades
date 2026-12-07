import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BookOpen, ChevronDown, CircleAlert, ClipboardList, Download, LayoutDashboard, LibraryBig, LogOut, Pin, Plus, RefreshCw, Search, Settings, UserRound, UsersRound, X } from 'lucide-react'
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
import { useOpportunityActions } from './sources/opportunity-actions.jsx'
import { Brand, Login, Profile, SourcePreferences, UserManagement } from './account.jsx'
import './styles.css'
import './account.css'
import './sources/sources.css'
import './panel.css'
import './analysis.css'
import './dark.css'

const empty = { items: [], syncedAt: null }
const selectedHash = () => window.location.hash.slice(1)

function SourceTab({ source, catalogs, updatingAll, explore, watch }) {
  const [detail, setDetail] = useState(null)
  const { id } = source
  const { entries, request } = catalogs
  const entry = entries.get(id)
  const { catalog = empty, loading = !entry, syncing, error } = entry ?? {}
  const View = sourceViews[id]

  useEffect(() => {
    request(id, { explore, readSaved: true })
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
    <View {...{ source, catalog, loading, syncing: syncing || updatingAll, error, onSync, explore, onDetails, watch }} />
    {detail && <OpportunityDialog source={source} detailPath={detailPath} {...detail} {...{ watch, explore }} onClose={() => setDetail(null)} />}
  </>
}

function closeProfileMenu(menu) {
  menu.open = false
  menu.querySelector('summary').focus()
}

function SourcePicker({ sources, onAdd, activeId, dialog }) {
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
        <div className="source-bar-actions">
          <button type="button" aria-label="Adicionar fontes" title="Adicionar fontes" aria-haspopup="dialog" onClick={() => {
            dialog.current.close()
            onAdd()
          }}><Plus size={20} aria-hidden="true" /></button>
          <button type="button" aria-label="Fechar fontes" onClick={() => dialog.current.close()}><X size={21} aria-hidden="true" /></button>
        </div>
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

function SourcePreferencesDialog({ user, sources, onClose, onSaved }) {
  const dialog = useRef(null)
  useEffect(() => { dialog.current.showModal() }, [])
  return <dialog ref={dialog} className="opportunity-dialog source-preferences-dialog" aria-labelledby="source-preferences-title"
    onClose={onClose} onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
    <button type="button" className="opportunity-dialog-close source-preferences-close" aria-label="Fechar seleção de fontes"
      onClick={() => dialog.current.close()}><X size={20} aria-hidden="true" /></button>
    <SourcePreferences user={user} sources={sources} headingId="source-preferences-title" saveLabel="Salvar fontes"
      onSaved={updated => { dialog.current.close(); onSaved(updated) }} />
  </dialog>
}

function Catalog({ user, catalogs, selectedId, onProfile, onManage, onLogout, onIdentity }) {
  const [sources, setSources] = useState(null)
  const [updatingAll, setUpdatingAll] = useState(false)
  const [panelRevision, setPanelRevision] = useState(0)
  const [result, setResult] = useState(null)
  const [fatal, setFatal] = useState('')
  const [editingSources, setEditingSources] = useState(false)
  const [sourcesPinned, setSourcesPinned] = useState(() => {
    try { return localStorage.getItem('radar-source-bar-pinned') === 'true' } catch { return false }
  })
  const [sourcesPreview, setSourcesPreview] = useState(false)
  const sourcesExpanded = sourcesPinned || sourcesPreview
  const profileMenu = useRef(null)
  const sourceDialog = useRef(null)
  useEffect(() => {
    api('sources?all=1').then(setSources).catch(error => setFatal(error.message))
  }, [])
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [selectedId])
  useEffect(() => {
    function closeOutside(event) {
      const menu = profileMenu.current
      if (menu?.open && !menu.contains(event.target)) menu.open = false
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [])
  const [section, analysisParams = ''] = selectedId.split('?')
  const analysis = section === 'analises'
  const watch = useOpportunityActions(analysis, panelRevision)
  const profileIds = useMemo(() => new Set((user.sourceIds ?? []).map(id => id === 'conexoes' ? 'petrobras' : id)), [user.sourceIds])
  const profileSources = useMemo(() => orderSources(sources ?? []).filter(source => profileIds.has(source.id)), [sources, profileIds])
  const requestedSource = section.startsWith('explorar-fontes/') ? section.split('/')[1] : section
  const active = profileSources.find(source => source.id === (requestedSource === 'conexoes' ? 'petrobras' : requestedSource))
  useEffect(() => {
    if (!sources || analysis || selectedId === 'painel') return
    const fallback = profileSources.find(source => source.id === 'finep') ?? profileSources[0]
    const canonical = active?.id ?? fallback?.id ?? 'painel'
    if (canonical !== selectedId) {
      window.history.replaceState(null, '', '#' + canonical)
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    }
  }, [sources, active, analysis, selectedId, profileSources])

  useEffect(() => {
    if (!active || profileSources.length < 2) return
    const index = profileSources.findIndex(source => source.id === active.id)

    function browseSources(event) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
      if (!direction || document.querySelector('dialog[open], .radar-profile[open]')) return
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('input, textarea, select, [contenteditable], [role="region"][tabindex]')) return
      const length = profileSources.length
      const nextIndex = (index + direction + length) % length
      const next = profileSources[nextIndex]
      const nav = target?.closest('.source-tabs')
      event.preventDefault()
      window.location.hash = next.id
      nav?.querySelector(`a[href="#${next.id}"]`)?.focus({ preventScroll: true })
    }

    window.addEventListener('keydown', browseSources)
    return () => window.removeEventListener('keydown', browseSources)
  }, [active, profileSources])

  function toggleSourcePin() {
    const next = !sourcesPinned
    setSourcesPinned(next)
    try { localStorage.setItem('radar-source-bar-pinned', String(next)) } catch {}
  }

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

  const refreshLabel = updatingAll ? 'Atualizando fontes…' : 'Atualizar minhas fontes'
  const actions = <div className="radar-shortcuts" role="group" aria-label="Ações das minhas fontes">
    <button type="button" className="radar-header-icon" onClick={refreshAll} disabled={!profileSources.length || updatingAll}
      aria-label={refreshLabel} title={refreshLabel}>
      <RefreshCw size={18} aria-hidden="true" className={updatingAll ? 'spinning' : undefined} />
    </button>
    <a href="/api/backup" className="radar-header-icon" aria-label="Exportar JSON" title="Exportar JSON">
      <Download size={18} aria-hidden="true" />
    </a>
  </div>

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
          </nav>
          <div className="radar-header-end">
            {actions}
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
                <p className="radar-profile-menu-name">
                  <span>{user.name}</span>
                  {user.role === 'admin' && <span className="radar-profile-admin" role="img" aria-label="Administrador" title="Administrador" />}
                </p>
                <button className="global-backup" onClick={onProfile}><Settings size={17} aria-hidden="true" /> Preferências</button>
                {onManage && <button className="global-backup" onClick={onManage}><UsersRound size={17} aria-hidden="true" /> Gestão de usuários</button>}
                <button className="global-backup radar-signout" onClick={onLogout}><LogOut size={17} aria-hidden="true" /> Sair</button>
              </div>
            </details>
          </div>
        </div>
      </header>
      {sources?.length > 0 && <div className="source-bar"
        onPointerLeave={event => { if (event.pointerType === 'mouse') setSourcesPreview(false) }}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setSourcesPreview(false) }}
        onKeyDown={event => { if (event.key === 'Escape') setSourcesPreview(false) }}>
        <div className="radar-nav-width source-bar-content">
          <button type="button" className="source-bar-toggle source-bar-trigger" aria-controls="radar-source-tabs"
            aria-expanded={sourcesExpanded} onPointerEnter={event => { if (event.pointerType === 'mouse') setSourcesPreview(true) }}
            onClick={() => setSourcesPreview(true)}>
            Fontes
          </button>
          <div className="source-bar-drawer" data-expanded={sourcesExpanded}
            inert={sourcesExpanded ? undefined : ''} aria-hidden={!sourcesExpanded}>
            <div className="source-bar-drawer-content">
              <nav id="radar-source-tabs" className="source-tabs"
                aria-label="Fontes de oportunidades" aria-keyshortcuts="ArrowLeft ArrowRight">
                {profileSources.map(source => <a key={source.id} href={'#' + source.id} aria-current={active?.id === source.id ? 'page' : undefined}>{source.name}</a>)}
                {profileSources.length > 0 && <div className="source-tab-picker">
                  <label htmlFor="source-tab-picker">Fontes</label>
                  <select id="source-tab-picker" value={active && profileIds.has(active.id) ? active.id : ''} onChange={event => { window.location.hash = event.target.value }}>
                    <option value="" disabled>Escolher fonte</option>
                    {profileSources.map(source => <option key={source.id} value={source.id}>{source.name}</option>)}
                  </select>
                </div>}
                <button type="button" className="source-bar-toggle source-bar-add" title="Adicionar fontes" aria-label="Adicionar fontes"
                  aria-haspopup="dialog" onClick={() => setEditingSources(true)}><Plus size={18} aria-hidden="true" /></button>
              </nav>
              {sourcesExpanded && <button type="button" className="source-bar-toggle source-bar-pin"
                title={sourcesPinned ? 'Soltar barra de fontes' : 'Fixar barra de fontes'}
                aria-label="Fixar barra de fontes" aria-pressed={sourcesPinned} onClick={toggleSourcePin}>
                <Pin size={14} fill={sourcesPinned ? 'currentColor' : 'none'} aria-hidden="true" />
              </button>}
            </div>
          </div>
        </div>
      </div>}
    </div>
    <nav className="radar-mobile-nav" aria-label="Navegação principal">
      {panelLink}
      <button type="button" className="panel-nav" disabled={!sources?.length}
        aria-haspopup="dialog" aria-current={active ? 'page' : undefined} onClick={() => sourceDialog.current.showModal()}>
        <LibraryBig size={19} aria-hidden="true" /> Fontes
      </button>
      {analysisLink}
      {tutorialLink}
    </nav>
    <SourcePicker sources={profileSources} onAdd={() => setEditingSources(true)} activeId={active?.id} dialog={sourceDialog} />
    {editingSources && <SourcePreferencesDialog user={user} sources={sources} onClose={() => setEditingSources(false)}
      onSaved={onIdentity} />}
    <main className="shell radar-catalog-content">
      {fatal && <p role="alert" className="notice"><CircleAlert size={18} />{fatal}</p>}
      {!sources && !fatal && <p className="source-empty" role="status">Carregando fontes…</p>}
      {result && <p role="status" className={result.failed?.length || result.error ? 'notice batch-result' : 'batch-result'}>
        {result.error || `${result.updated} fontes atualizadas.`}
        {result.failed?.length > 0 && ' Falha em: ' + result.failed.map(source => source.name).join(', ') + '.'}
      </p>}
      {sources && selectedId === 'painel' && !profileSources.length && <p className="source-empty">Escolha fontes em Preferências para começar.</p>}
      {active && <SourceTab key={active.id} source={active} catalogs={catalogs} updatingAll={updatingAll} watch={watch} />}
      {sources && analysis && <Analysis key={analysisParams} batchId={new URLSearchParams(analysisParams).get('lote')}
        revision={panelRevision} sources={profileSources} watch={watch} />}
      {profileSources.length > 0 && selectedId === 'painel' && <Panel revision={panelRevision} watch={watch} />}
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

function SignedIn({ user, hash, onIdentity, onLogout }) {
  const catalogs = useSourceCatalogs(user.id)
  const [page, sourceId = ''] = hash.split('/')
  const profile = page === 'preferencias'
  const managing = page === 'gestao-usuarios' && user.role === 'admin'
  const returnHash = window.history.state?.radarReturn ?? 'fontes'
  const route = (next, { from = returnHash } = {}) => {
    if (next === selectedHash()) return
    window.history.pushState({ radarReturn: from }, '', '#' + next)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  }
  const open = next => route(next, { from: profile || managing ? returnHash : hash || 'fontes' })
  const close = () => route(returnHash)
  const openManagement = user.role === 'admin' ? () => open('gestao-usuarios') : undefined

  if (managing) return <UserManagement user={user} onClose={close} onLogout={onLogout} />
  if (profile) return <Profile user={user} settings={sourceId === 'configuracoes'}
    onSettings={enabled => route(enabled ? 'preferencias/configuracoes' : 'preferencias')}
    onClose={close} onLogout={onLogout} onManage={openManagement} onIdentity={onIdentity}
    onSaved={updated => {
      onIdentity(updated)
      const keepPage = returnHash === 'painel' || returnHash.split('?')[0] === 'analises' || updated.sourceIds.includes(returnHash)
      route(keepPage ? returnHash : 'fontes')
    }} />
  return <Catalog user={user} onIdentity={onIdentity} catalogs={catalogs} selectedId={hash} onProfile={() => open('preferencias')} onManage={openManagement} onLogout={onLogout} />
}

function App() {
  const [user, setUser] = useState(undefined)
  const [hash, setHash] = useState(selectedHash)
  const action = accountAction(hash)
  const tutorialReturn = useRef('painel')
  const tutorial = hash === 'tutorial' || hash.startsWith('tutorial/')

  useEffect(() => {
    if (user && !tutorial && !action) tutorialReturn.current = hash || 'painel'
  }, [user, hash, tutorial, action])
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

  if (tutorial) return <Tutorial signedIn={Boolean(user)} hash={hash} returnHash={tutorialReturn.current} />
  if (error) return <main className="shell"><p className="notice" role="alert">{error}</p><button className="account-link" onClick={() => window.location.reload()}>Tentar novamente</button></main>
  if (user === undefined) return <main className="shell"><p className="source-empty" role="status">Carregando acesso…</p></main>
  if (!user || action) return <Login action={action} onLogin={setUser} onBack={finishAccountAction} />
  return <SignedIn key={user.id} user={user} hash={hash} onIdentity={setUser} onLogout={logout} />
}

createRoot(document.getElementById('root')).render(<App />)
