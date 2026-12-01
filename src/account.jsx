import { useEffect, useState } from 'react'
import { Check, LogOut, Radar, Search } from 'lucide-react'
import { api } from './api.js'

const roleName = role => role === 'admin' ? 'Administrador' : 'Pesquisador'

export function Brand() {
  return <div className="brand"><span className="brand-icon"><Radar size={22} /></span><span>Radar <strong>de Oportunidades</strong></span></div>
}

export function Login({ token, onLogin, onBack }) {
  const [recover, setRecover] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const title = token ? 'Redefinir senha' : recover ? 'Recuperar senha' : 'Entrar'
  function back() {
    setRecover(false)
    setNotice('')
    setError('')
    onBack()
  }
  async function submit(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    if (token && fields.password !== fields.confirm) return setError('As senhas não coincidem.')
    setBusy(true)
    setNotice('')
    setError('')
    try {
      if (token) {
        await api('recovery/reset', 'POST', { token, password: fields.password })
        setRecover(false)
        onBack()
        setNotice('Senha redefinida. Entre com a nova senha.')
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
      <p>{token ? 'Use pelo menos 14 caracteres.' : recover ? 'Informe o e-mail cadastrado no Radar.' : 'Acesse o catálogo com as fontes que você acompanha.'}</p>
      <form onSubmit={submit} key={title}>
        {!token && <label>E-mail<input name="email" type="email" autoComplete="username" maxLength="254" required /></label>}
        {(token || !recover) && <label>{token ? 'Nova senha' : 'Senha'}<input name="password" type="password" autoComplete={token ? 'new-password' : 'current-password'} minLength={token ? 14 : undefined} maxLength="128" required /></label>}
        {token && <label>Confirmar nova senha<input name="confirm" type="password" autoComplete="new-password" minLength="14" maxLength="128" required /></label>}
        {error && <p className="account-error" role="alert">{error}</p>}
        {notice && <p className="account-success" role="status">{notice}</p>}
        <button className="account-primary" disabled={busy}>{busy ? 'Aguarde…' : token ? 'Salvar nova senha' : recover ? 'Enviar link' : 'Entrar'}</button>
      </form>
      {recover || token ? <button className="account-link" onClick={back}>Voltar ao login</button> :
        <button className="account-link" onClick={() => { setRecover(true); setError(''); setNotice('') }}>Esqueci minha senha</button>}
    </section>
  </main>
}

function Sources({ user, onSaved }) {
  const [sources, setSources] = useState([])
  const [selected, setSelected] = useState(new Set(user.sourceIds || []))
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    api('sources?all=1').then(setSources).catch(failure => setError(failure.message))
  }, [])
  const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
  const visible = sources.filter(source => normalize(source.name).includes(normalize(query.trim())))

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
    <h2>Minhas fontes</h2>
    <p>Escolha quais aparecerão na navegação do Radar.</p>
    <div className="source-options-toolbar">
      <label className="search"><Search size={17} /><input type="search" aria-label="Buscar fontes" placeholder="Pesquisar fonte" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <button type="button" className="account-link" onClick={() => setSelected(new Set(sources.map(source => source.id)))}>Selecionar todas</button>
      <button type="button" className="account-link" onClick={() => setSelected(new Set())}>Limpar</button>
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
    {error && <p className="account-error" role="alert">{error}</p>}
    <div className="account-foot"><span aria-live="polite">{sources.filter(source => selected.has(source.id)).length} selecionadas</span><button className="account-primary" disabled={busy || !sources.some(source => selected.has(source.id))}><Check size={17} /> Salvar e abrir o Radar</button></div>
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
  useEffect(() => {
    api('admin/users').then(data => setUsers(data.users)).catch(failure => setError(failure.message))
  }, [])
  async function create(event) {
    event.preventDefault()
    const form = event.currentTarget
    setBusy(true)
    setError('')
    setCreated(null)
    try {
      const account = await api('admin/users', 'POST', Object.fromEntries(new FormData(form)))
      setCreated(account)
      form.reset()
      setUsers((await api('admin/users')).users)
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
    <h2>Gestão de usuários</h2>
    <form className="create-account" onSubmit={create}>
      <label>Nome<input name="name" required maxLength="120" /></label>
      <label>E-mail<input name="email" type="email" required maxLength="254" /></label>
      <button className="account-primary" disabled={busy}>Criar pesquisador</button>
    </form>
    {created && <p className="account-success" role="status">Conta criada para {created.login}. Senha inicial <code>{created.password}</code><button className="account-link" onClick={() => setCreated(null)}>Ocultar</button></p>}
    {error && <p className="account-error" role="alert">{error}</p>}
    <ul className="user-list">
      {users.map(account => <li key={account.id}>
        <div><strong>{account.name}</strong><span>{account.login}</span></div>
        <span>{roleName(account.role)} · {account.disabled ? 'Suspenso' : 'Ativo'}</span>
        {account.id !== user.id && <div className="user-actions">
          {!account.disabled && <button className="account-link" disabled={busy} onClick={() => change(account, account.role === 'admin' ? 'demote' : 'promote')}>{account.role === 'admin' ? 'Tornar pesquisador' : 'Promover a admin'}</button>}
          <button className="account-link" disabled={busy} onClick={() => change(account, account.disabled ? 'enable' : 'disable')}>{account.disabled ? 'Reativar' : 'Suspender'}</button>
        </div>}
      </li>)}
    </ul>
  </section>
}

export function Profile({ user, onSaved, onClose, onLogout }) {
  return <>
    <header className="topbar"><div className="shell topbar-content"><Brand /><div className="global-actions">
      {user.sourceIds?.length > 0 && <button className="update-all" onClick={onClose}>Voltar ao Radar</button>}
      <button className="update-all" onClick={onLogout}><LogOut size={16} /> Sair</button>
    </div></div></header>
    <main className="shell account-page">
      <p className="account-identity">{user.name} · {roleName(user.role)}</p>
      <h1>Meu perfil</h1>
      <Sources user={user} onSaved={onSaved} />
      {user.role === 'admin' && <Users user={user} />}
      <Password />
    </main>
  </>
}
