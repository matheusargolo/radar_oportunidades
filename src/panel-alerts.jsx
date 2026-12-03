import { useEffect, useState } from 'react'
import { api } from './api.js'

export function PanelAlerts({ query, sourceId, openOnly, sources }) {
  const [alerts, setAlerts] = useState(null)
  const [emailEnabled, setEmailEnabled] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    api('alerts').then(data => {
      if (active) {
        setAlerts(data.alerts)
        setEmailEnabled(data.emailEnabled)
      }
    }).catch(failure => {
      if (active) setError(failure.message)
    })
    return () => { active = false }
  }, [retry])

  const saved = alerts?.some(alert => alert.query === query.trim() && alert.sourceId === sourceId && alert.openOnly === openOnly)

  async function change(removeId) {
    setBusy(true)
    setError('')
    setStatus('')
    try {
      if (removeId) {
        await api('alerts/' + removeId, 'DELETE')
        setAlerts(current => current.filter(alert => alert.id !== removeId))
        setStatus('Alerta removido.')
      } else {
        const { alert } = await api('alerts', 'POST', { query, sourceId, openOnly })
        setAlerts(current => current.some(item => item.id === alert.id) ? current : [...current, alert])
        setStatus('Alerta salvo.')
      }
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <details className="panel-alerts">
    <summary>Alertas por e-mail{alerts && ` (${alerts.length}/10)`}</summary>
    <p>Salve a busca e os filtros acima para receber novas oportunidades à noite.</p>
    {!emailEnabled && <p>O envio de e-mails aguarda configuração do Radar.</p>}
    {alerts && <button className="source-refresh" type="button" onClick={() => change()}
      disabled={busy || saved || alerts.length >= 10 || !query.trim() || !sources.length}>
      {saved ? 'Busca já salva' : 'Salvar busca como alerta'}
    </button>}
    {!alerts && !error && <p role="status">Carregando alertas…</p>}
    {alerts?.length > 0 && <ul>
      {alerts.map(alert => <li key={alert.id}>
        <div><strong>{alert.query}</strong>
          <span>{alert.sourceId ? sources.find(source => source.id === alert.sourceId)?.name ?? 'Fonte fora do perfil' : 'Todas as minhas fontes'}
            {' · '}{alert.openOnly ? 'Aceitando propostas ou inscrições' : 'Todas as situações'}</span>
        </div>
        <button className="account-link" type="button" disabled={busy} aria-label={`Remover alerta ${alert.query}`}
          onClick={() => change(alert.id)}>Remover</button>
      </li>)}
    </ul>}
    {status && <p role="status">{status}</p>}
    {error && <p role="alert">{error} {!alerts && <button className="account-link" type="button"
      onClick={() => { setError(''); setRetry(value => value + 1) }}>Tentar novamente</button>}</p>}
  </details>
}
