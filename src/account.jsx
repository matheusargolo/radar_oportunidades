import { useEffect, useState } from 'react'
import { ArrowLeft, BookOpen, Check, LogOut, Moon, Search, Settings, Sun, UsersRound } from 'lucide-react'
import { api } from './api.js'
import { useTheme } from './theme.js'
import { orderSources } from './source-order.js'
import { ProfileAlerts, ProfileFollows } from './alerts.jsx'

function AccountRole({ role }) {
  return role === 'admin' ? <span className="account-role-admin">Administrador</span> : 'Pesquisador'
}

export function Brand() {
  return <div className="brand">Radar <strong>de Oportunidades</strong></div>
}

function Appearance() {
  const [theme, toggleTheme] = useTheme()
  const dark = theme === 'dark'

  return <section className="account-panel theme-control">
    <h2>Aparência</h2>
    <button type="button" className="account-primary" onClick={toggleTheme}>
      {dark ? <Sun size={17} /> : <Moon size={17} />}
      {dark ? 'Usar modo claro' : 'Usar modo escuro'}
    </button>
  </section>
}

export function Login({ action, onLogin, onBack }) {
  const [mode, setMode] = useState('login')
  const token = action?.token
  const invitation = action?.kind === 'convite'
  const confirmEmail = action?.kind === 'confirmar-email'
  const recover = !token && mode === 'recover'
  const register = !token && mode === 'register'
  const newPassword = (token && !confirmEmail) || register
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const title = confirmEmail ? 'Confirmar novo e-mail' : invitation ? 'Aceitar convite' : token ? 'Redefinir senha' : register ? 'Solicitar cadastro' : recover ? 'Recuperar senha' : 'Entrar'
  function back() {
    setMode('login')
    setNotice('')
    setError('')
    onBack()
  }
  async function submit(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    if (newPassword && fields.password !== fields.confirm) return setError('As senhas não coincidem.')
    setBusy(true)
    setNotice('')
    setError('')
    try {
      if (token) {
        const path = confirmEmail ? 'profile/email/confirm' : invitation ? 'invitations/accept' : 'recovery/reset'
        await api(path, 'POST', { token, password: fields.password })
        setMode('login')
        await onBack()
        setNotice(confirmEmail ? 'E-mail atualizado. Entre com o novo endereço.' : invitation ? 'Convite aceito. Entre com seu e-mail e senha.' : 'Senha redefinida. Entre com a nova senha.')
      } else if (register) {
        await api('registration', 'POST', fields)
        setMode('login')
        setNotice('Solicitação recebida. Aguarde a aprovação de um administrador.')
      } else if (recover) {
        await api('recovery', 'POST', { email: fields.email })
        setNotice('Se houver uma conta ativa com esse e-mail, enviaremos o link de recuperação.')
      } else {
        const { user } = await api('session', 'POST', { login: fields.email, password: fields.password })
        onLogin(user)
      }
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <main className="login-page">
    <section className="login-card" aria-labelledby="login-title">
      <Brand />
      <h1 id="login-title">{title}</h1>
      <p>{confirmEmail ? 'Depois da confirmação, use o novo e-mail para entrar.' : invitation ? 'Crie a senha da sua conta para aceitar o convite.' : token ? 'Use pelo menos 14 caracteres.' : register ? 'Seu acesso será liberado após a aprovação de um administrador.' : recover ? 'Informe o e-mail cadastrado no Radar.' : 'Acesse o catálogo com as fontes que você acompanha.'}</p>
      <form onSubmit={submit} key={title}>
        {register && <label>Nome<input name="name" autoComplete="name" maxLength="120" required /></label>}
        {!token && <label>E-mail<input name="email" type="email" autoComplete="username" maxLength="254" required /></label>}
        {(!recover && !confirmEmail) && <label>{newPassword ? 'Nova senha' : 'Senha'}<input name="password" type="password" autoComplete={newPassword ? 'new-password' : 'current-password'} minLength={newPassword ? 14 : undefined} maxLength="128" required /></label>}
        {newPassword && <label>Confirmar nova senha<input name="confirm" type="password" autoComplete="new-password" minLength="14" maxLength="128" required /></label>}
        {error && <p className="account-error" role="alert">{error}</p>}
        {notice && <p className="account-success" role="status">{notice}</p>}
        <button className="account-primary" disabled={busy}>{busy ? 'Aguarde…' : confirmEmail ? 'Confirmar e-mail' : invitation ? 'Aceitar convite' : token ? 'Salvar nova senha' : register ? 'Enviar cadastro' : recover ? 'Enviar link' : 'Entrar'}</button>
      </form>
      {recover || token || register ? <button className="account-link" onClick={back}>Voltar ao login</button> :
        <div className="login-links"><button className="account-link" onClick={() => { setMode('recover'); setError(''); setNotice('') }}>Esqueci minha senha</button><button className="account-link" onClick={() => { setMode('register'); setError(''); setNotice('') }}>Criar conta</button><a className="account-link" href="#tutorial">Tutorial</a></div>}
    </section>
  </main>
}

export function SourcePreferences({ user, sources, sourceError, onSaved, headingId, saveLabel = 'Salvar e abrir o Radar' }) {
  const [selected, setSelected] = useState(new Set(user.sourceIds || []))
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
  const term = normalize(query.trim())
  const visible = orderSources(sources.filter(source => normalize(source.name).includes(term)))

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { user: next } = await api('profile/sources', 'PUT', { sourceIds: sources.filter(source => selected.has(source.id)).map(source => source.id) })
      onSaved(next)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <form className="account-panel" onSubmit={save}>
    <h2 id={headingId}>Minhas fontes</h2>
    <p>Escolha quais aparecerão na navegação do Radar.</p>
    <div className="source-options-toolbar">
      <label className="search"><Search size={17} /><input type="search" aria-label="Buscar fontes" placeholder="Pesquisar fonte" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <div className="source-options-actions">
        <button type="button" className="account-primary" onClick={() => setSelected(new Set(sources.map(source => source.id)))}>Selecionar todas</button>
        <button type="button" className="account-primary" onClick={() => setSelected(new Set())}>Limpar</button>
      </div>
    </div>
    <div className="source-options">
      {visible.map(source => <label key={source.id} className={selected.has(source.id) ? 'is-chosen' : ''}>
        <input type="checkbox" checked={selected.has(source.id)} onChange={event => {
          const next = new Set(selected)
          if (event.target.checked) next.add(source.id)
          else next.delete(source.id)
          setSelected(next)
        }} />
        <span>{source.name}</span>
      </label>)}
    </div>
    {(error || sourceError) && <p className="account-error" role="alert">{error || sourceError}</p>}
    <div className="account-foot"><span aria-live="polite">{sources.filter(source => selected.has(source.id)).length} selecionadas</span><button className="account-primary" disabled={busy || !sources.some(source => selected.has(source.id))}><Check size={17} /> {saveLabel}</button></div>
  </form>
}

function Password() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  async function save(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = Object.fromEntries(new FormData(form))
    if (fields.password !== fields.confirm) return setMessage({ error: 'As senhas não coincidem.' })
    setBusy(true)
    try {
      await api('profile/password', 'PUT', { oldPassword: fields.oldPassword, password: fields.password })
      form.reset()
      setMessage({ success: 'Senha atualizada.' })
    } catch (error) {
      setMessage({ error: error.message })
    } finally {
      setBusy(false)
    }
  }
  return <form className="account-panel account-form" onSubmit={save}>
    <h2>Alterar senha</h2>
    <label>Senha atual<input name="oldPassword" type="password" autoComplete="current-password" required /></label>
    <label>Nova senha<input name="password" type="password" autoComplete="new-password" minLength="14" maxLength="128" required /></label>
    <label>Confirmar nova senha<input name="confirm" type="password" autoComplete="new-password" minLength="14" maxLength="128" required /></label>
    {message && <p className={message.error ? 'account-error' : 'account-success'} role={message.error ? 'alert' : 'status'}>{message.error || message.success}</p>}
    <button className="account-primary" disabled={busy}>Alterar senha</button>
  </form>
}

function Users({ user }) {
  const [users, setUsers] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(null)
  const [invitations, setInvitations] = useState([])
  useEffect(() => {
    Promise.all([api('admin/users'), api('admin/invitations')]).then(([data, sent]) => { setUsers(data.users); setInvitations(sent.invitations) }).catch(failure => setError(failure.message))
  }, [])
  async function create(event) {
    event.preventDefault()
    const form = event.currentTarget
    setBusy(true)
    setError('')
    setCreated(null)
    try {
      const fields = Object.fromEntries(new FormData(form))
      await sendInvite(fields)
      form.reset()
    } catch (failure) { setError(failure.message) } finally { setBusy(false) }
  }
  async function sendInvite(fields) {
    await api('admin/invitations', 'POST', fields)
    setCreated(fields.email)
    setInvitations((await api('admin/invitations')).invitations)
  }
  async function manageInvite(invite, resend) {
    setBusy(true)
    setError('')
    try {
      if (resend) await sendInvite({ email: invite.login, name: invite.name })
      else setInvitations((await api('admin/invitations', 'DELETE', { email: invite.login })).invitations)
    } catch (failure) { setError(failure.message) } finally { setBusy(false) }
  }
  async function change(account, action) {
    if (action === 'disable' && !window.confirm('Suspender o acesso de ' + account.name + '?')) return
    setBusy(true)
    setError('')
    try {
      setUsers((await api('admin/users/' + account.id, 'PATCH', { action })).users)
    } catch (failure) { setError(failure.message) } finally { setBusy(false) }
  }
  return <section className="account-panel">
    <form className="create-account" onSubmit={create}>
      <label>Nome<input name="name" required maxLength="120" /></label>
      <label>E-mail<input name="email" type="email" required maxLength="254" /></label>
      <button className="account-primary" disabled={busy}>Enviar convite</button>
    </form>
    {created && <p className="account-success" role="status">Convite enviado para {created}. O link vale por 72 horas. <button className="account-link" onClick={() => setCreated(null)}>Ocultar</button></p>}
    {error && <p className="account-error" role="alert">{error}</p>}
    {invitations.length > 0 && <>
      <h3>Convites</h3>
      <ul className="user-list">
        {invitations.map(invite => <li key={invite.login}>
          <div className="user-name"><strong>{invite.name}</strong><span>{invite.login}</span></div>
          <span className="user-status user-invitation-status">{invite.expiresAt > Date.now() ? 'Válido até ' + new Date(invite.expiresAt).toLocaleString('pt-BR') : 'Expirado'}</span>
          <div className="user-actions"><button className="account-link" disabled={busy} onClick={() => manageInvite(invite, true)}>Reenviar</button><button className="account-link" disabled={busy} onClick={() => manageInvite(invite, false)}>Cancelar convite</button></div>
        </li>)}
      </ul>
    </>}
    <h3>Contas</h3>
    <div className="user-list-head">
      <span>Nome e e-mail</span>
      <span>Papel</span>
      <span>Ativo</span>
      <span>Ações</span>
    </div>
    <ul className="user-list">
      {users.map(account => <li key={account.id}>
        <div className="user-name"><strong>{account.name}</strong><span>{account.login}</span></div>
        <span className="user-role"><AccountRole role={account.role} /></span>
        <span className="user-status">{account.disabled ? 'Suspenso' : account.pending ? 'Aguardando aprovação' : 'Ativo'}</span>
        {account.id !== user.id && <div className="user-actions">
          {account.pending && !account.disabled && <button className="account-link" disabled={busy} onClick={() => change(account, 'approve')}>Aprovar cadastro</button>}
          {!account.disabled && !account.pending && <button className="account-link" disabled={busy} onClick={() => change(account, account.role === 'admin' ? 'demote' : 'promote')}>{account.role === 'admin' ? 'Tornar pesquisador' : 'Promover a admin'}</button>}
          <button className="account-link" disabled={busy} onClick={() => change(account, account.disabled ? 'enable' : 'disable')}>{account.disabled ? 'Reativar' : 'Suspender'}</button>
        </div>}
      </li>)}
    </ul>
  </section>
}

function AccountNavigation({ children, onLogout }) {
  return <header className="topbar"><div className="radar-nav-width topbar-content"><Brand /><nav aria-label="Navegação da conta" className="global-actions account-header-actions">
    {children}
    <button className="global-backup" onClick={onLogout}><LogOut size={17} aria-hidden="true" /> Sair</button>
  </nav></div></header>
}

export function UserManagement({ user, onClose, onLogout }) {
  return <>
    <AccountNavigation onLogout={onLogout}>
      <button className="panel-nav" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> Voltar</button>
    </AccountNavigation>
    <main className="shell account-page">
      <h1>Gestão de usuários</h1>
      <Users user={user} />
    </main>
  </>
}

export function Profile({ user, settings, onSettings, onSaved, onIdentity, onManage, onClose, onLogout }) {
  const [sources, setSources] = useState([])
  const [sourceError, setSourceError] = useState('')
  useEffect(() => {
    api('sources?all=1').then(setSources).catch(failure => setSourceError(failure.message))
  }, [])

  return <>
    <AccountNavigation onLogout={onLogout}>
      <button className="panel-nav" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> Voltar ao Radar</button>
      <button className="global-backup" onClick={() => onSettings(!settings)}><Settings size={17} aria-hidden="true" />{settings ? 'Voltar às preferências' : 'Configurações'}</button>
      {onManage && <button className="global-backup" onClick={onManage}><UsersRound size={17} aria-hidden="true" /> Gestão de usuários</button>}
      <a className="panel-nav" href="#tutorial"><BookOpen size={17} aria-hidden="true" /> Tutorial</a>
    </AccountNavigation>
    <main className="shell account-page">
      <p className="account-identity">{user.name} · <AccountRole role={user.role} /></p>
      <h1>{settings ? 'Configurações' : 'Preferências'}</h1>
      {settings && <>
        <ProfileDetails user={user} onUpdate={onIdentity} />
        <Password />
      </>}
      <div hidden={settings}>
        <Appearance />
        <ProfileAlerts user={user} sources={orderSources(sources.filter(source => user.sourceIds?.includes(source.id)))} />
        <ProfileFollows sources={sources} />
        <SourcePreferences user={user} sources={sources} sourceError={sourceError} onSaved={onSaved} />
      </div>
    </main>
  </>
}

function ProfileDetails({ user, onUpdate }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  async function save(event, emailChange) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = Object.fromEntries(new FormData(form))
    setBusy(true)
    setMessage(null)
    try {
      if (emailChange) {
        await api('profile/email', 'PUT', fields)
        form.reset()
        setMessage({ text: 'Confirme no link enviado ao novo e-mail. Seu endereço atual continua válido até lá.' })
      } else {
        onUpdate((await api('profile', 'PUT', fields)).user)
        setMessage({ text: 'Nome atualizado.' })
      }
    } catch (failure) { setMessage({ text: failure.message, error: true }) } finally { setBusy(false) }
  }
  return <section className="account-panel">
    <h2>Dados pessoais</h2>
    <p>E-mail de acesso <strong>{user.login}</strong></p>
    <form className="create-account" onSubmit={event => save(event, false)}>
      <label>Nome de exibição<input key={user.name} name="name" autoComplete="name" defaultValue={user.name} maxLength="120" required /></label>
      <button className="account-primary" disabled={busy}>Salvar nome</button>
    </form>
    <form className="create-account" onSubmit={event => save(event, true)}>
      <label>Novo e-mail<input name="email" type="email" maxLength="254" required /></label>
      <label>Confirme com sua senha<input name="password" type="password" autoComplete="current-password" maxLength="128" required /></label>
      <button className="account-primary" disabled={busy}>Enviar confirmação</button>
    </form>
    {message && <p className={message.error ? 'account-error' : 'account-success'} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
  </section>
}
