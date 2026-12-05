import { useEffect, useState } from 'react'
import { Bell, BellRing } from 'lucide-react'
import { maxQueryLength } from '../server/opportunity-search.js'
import { api } from './api.js'

function useSourceFollows() {
  const [sourceIds, setSourceIds] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    api('source-follows').then(result => {
      if (active) setSourceIds(result.sourceIds)
    }).catch(failure => {
      if (active) setError(failure.message)
    })
    return () => { active = false }
  }, [retry])

  async function change(id, following) {
    setBusy(true)
    setError('')
    try {
      await api('source-follows/' + id, following ? 'DELETE' : 'PUT')
      setSourceIds(ids => following ? ids.filter(value => value !== id) : [...new Set([...ids, id])])
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  const refresh = () => { setError(''); setRetry(value => value + 1) }
  return { sourceIds, busy, error, change, refresh }
}

function FollowError({ error, sourceIds, refresh }) {
  return error && <p className="account-error" role="alert">{error} {!sourceIds && <button type="button"
    className="account-link" onClick={refresh}>Tentar novamente</button>}</p>
}

export function FollowSource({ source }) {
  const follows = useSourceFollows()
  const following = follows.sourceIds?.includes(source.id)
  const Icon = following ? BellRing : Bell
  return <div className="source-follow">
    {(follows.sourceIds || !follows.error) && <button type="button" className="update-all"
      disabled={!follows.sourceIds || follows.busy} data-following={following}
      title={following ? 'Deixar de seguir' : 'Receber novas oportunidades desta fonte por e-mail'}
      aria-label={following ? `Deixar de seguir ${source.name}` : `Seguir ${source.name}`}
      onClick={() => follows.change(source.id, following)}><Icon size={17} aria-hidden="true" />{following ? 'Seguindo' : 'Seguir'}</button>}
    <FollowError {...follows} />
  </div>
}

export function ProfileFollows({ sources }) {
  const follows = useSourceFollows()
  return <section className="account-panel" aria-labelledby="profile-follows">
    <h2 id="profile-follows" className="alert-heading"><BellRing size={20} aria-hidden="true" />Fontes seguidas</h2>
    <p>Use <strong>Seguir</strong> na página de uma fonte para receber por e-mail as oportunidades que aparecerem depois.</p>
    {follows.sourceIds?.length > 0 && <ul className="alert-list">
      {follows.sourceIds.map(id => {
        const name = sources.find(source => source.id === id)?.name ?? id
        return <li key={id}><strong>{name}</strong><button type="button" className="account-link" disabled={follows.busy}
          aria-label={`Deixar de seguir ${name}`} onClick={() => follows.change(id, true)}>Deixar de seguir</button></li>
      })}
    </ul>}
    {follows.sourceIds?.length === 0 && <p>Você ainda não segue fontes.</p>}
    <FollowError {...follows} />
  </section>
}

function useAlerts() {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    api('alerts').then(result => {
      if (active) setData(result)
    }).catch(failure => {
      if (active) setError(failure.message)
    })
    return () => { active = false }
  }, [retry])

  async function change(work, status) {
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const update = await work()
      setData(current => ({ ...current, alerts: update(current.alerts) }))
      setStatus(status)
      return true
    } catch (failure) {
      setError(failure.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  function add(fields) {
    return change(async () => {
      const { alert } = await api('alerts', 'POST', fields)
      return current => current.some(item => item.id === alert.id) ? current : [...current, alert]
    }, 'Alerta salvo.')
  }

  function remove(id) {
    return change(async () => {
      await api('alerts/' + id, 'DELETE')
      return current => current.filter(alert => alert.id !== id)
    }, 'Alerta removido.')
  }

  const refresh = () => { setError(''); setRetry(value => value + 1) }
  return { data, busy, error, status, add, remove, refresh }
}

function AlertFeedback({ data, error, status, refresh }) {
  return <>
    {!data && !error && <p role="status">Carregando alertas…</p>}
    {data?.emailEnabled === false && <p>O envio de e-mails aguarda configuração do Radar.</p>}
    {status && <p className="account-success" role="status">{status}</p>}
    {error && <p className="account-error" role="alert">{error} {!data && <button className="account-link" type="button"
      onClick={refresh}>Tentar novamente</button>}</p>}
  </>
}

export function SavePanelAlert({ query, sourceId, openOnly, label = 'Salvar busca como alerta' }) {
  const alerts = useAlerts()
  const saved = alerts.data?.alerts.some(alert => alert.query === query && alert.sourceId === sourceId && alert.openOnly === openOnly)
  const full = alerts.data?.alerts.length >= 10

  return <div className="alert-shortcut">
    {alerts.data && <button className="source-refresh" type="button" disabled={alerts.busy || saved || full}
      onClick={() => alerts.add({ query, sourceId, openOnly })}><Bell size={17} aria-hidden="true" />
      {saved ? 'Alerta salvo' : label}</button>}
    {full && !saved && <p>Limite de 10 alertas atingido. Gerencie as buscas em Preferências.</p>}
    <AlertFeedback {...alerts} status={saved ? alerts.status : ''} />
  </div>
}

export function ProfileAlerts({ user, sources }) {
  const alerts = useAlerts()
  const [query, setQuery] = useState('')
  const saved = alerts.data?.alerts ?? []
  const hasSources = Boolean(user.sourceIds?.length)

  async function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    if (await alerts.add({ query, sourceId: fields.get('sourceId'), openOnly: fields.get('availability') === 'open' })) setQuery('')
  }

  return <section className="account-panel" aria-labelledby="profile-alerts">
    <h2 id="profile-alerts" className="alert-heading"><Bell size={20} aria-hidden="true" />Alertas por e-mail</h2>
    <p>As novidades serão enviadas para <strong>{user.login}</strong>. Você pode salvar até 10 buscas.</p>
    {!hasSources && <p>Salve suas fontes no perfil para criar um alerta.</p>}
    {alerts.data && hasSources && <form className="create-account alert-form" onSubmit={submit}>
      <label>Busca<input name="query" type="search" required maxLength={maxQueryLength}
        value={query} onChange={event => setQuery(event.target.value)} placeholder="(solar OU eólica) -bolsa" /></label>
      <label>Fonte<select name="sourceId">
        <option value="">Todas as minhas fontes</option>
        {sources.map(source => <option key={source.id} value={source.id}>{source.name}</option>)}
      </select></label>
      <label>Disponibilidade<select name="availability">
        <option value="open">Aceitando propostas ou inscrições</option>
        <option value="all">Todas as situações</option>
      </select></label>
      <button className="account-primary" disabled={alerts.busy || !query.trim() || saved.length >= 10}>Criar alerta</button>
    </form>}
    {alerts.data && <p>{saved.length} de 10 alertas cadastrados</p>}
    {saved.length > 0 && <ul className="alert-list">
      {saved.map(alert => <li key={alert.id}>
        <div><strong>{alert.query}</strong>
          <span>{alert.sourceId ? sources.find(source => source.id === alert.sourceId)?.name ?? 'Fonte fora do perfil' : 'Todas as minhas fontes'}
            {' · '}{alert.openOnly ? 'Aceitando propostas ou inscrições' : 'Todas as situações'}</span>
        </div>
        <button className="account-link" type="button" disabled={alerts.busy} aria-label={`Remover alerta ${alert.query}`}
          onClick={() => alerts.remove(alert.id)}>Remover</button>
      </li>)}
    </ul>}
    <AlertFeedback {...alerts} />
  </section>
}
