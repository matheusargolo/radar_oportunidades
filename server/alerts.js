import { displayDeadline } from './opportunities.js'
import { compilePanelQuery, indexPanelCatalog, searchPanel } from './opportunity-search.js'

const zone = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})
const runHour = '21'
const emailLimit = 50

export function nightAt(now) {
  const parts = Object.fromEntries(zone.formatToParts(now).map(({ type, value }) => [type, value]))
  const day = [parts.year, parts.month, parts.day].join('-')
  const start = new Date(now.getTime() - (Number(parts.minute) * 60 + Number(parts.second)) * 1000 - now.getUTCMilliseconds())
  return { day, start: start.toISOString(), active: parts.hour === runHour }
}

export function alertSources(store, saved) {
  const available = new Set(store.listSources().map(source => source.id))
  const ids = saved === null ? [] : JSON.parse(saved)
  return [...new Set(ids.map(store.publicSourceId).filter(id => available.has(id)))]
}

function sourceIsFresh(store, sourceId, times, since) {
  return store.collectorIds([sourceId]).every(id => typeof times[id] === 'string' && times[id] >= since)
}

function emailBody(alert, results, baseUrl) {
  const destination = new URL('/#painel', baseUrl)
  const entries = results.slice(0, emailLimit).map(({ item, source }) =>
    [item.title, source.name + ' · ' + displayDeadline(item.deadline), item.url].join('\n'))
  if (results.length > emailLimit) entries.push(`Veja as demais oportunidades no Painel.\n${destination.href}`)
  return [
    `A busca “${alert.query}” encontrou ${results.length} ${results.length === 1 ? 'nova oportunidade' : 'novas oportunidades'}.`,
    ...entries,
    `Gerencie seus alertas no Painel do Radar.\n${destination.href}`,
  ].join('\n\n')
}

export async function evaluateAlerts({ store, alerts, day, since, now, baseUrl, alertId, log = console }) {
  const runs = []
  const bySource = new Map()
  let failed = 0
  for (const alert of await alerts.due(day, alertId)) {
    try {
      const ids = alertSources(store, alert.source_ids).filter(id => !alert.source_id || id === alert.source_id)
      const run = { alert, query: compilePanelQuery(alert.query), results: new Map(), checked: new Set() }
      runs.push(run)
      for (const id of ids) {
        if (!bySource.has(id)) bySource.set(id, [])
        bySource.get(id).push(run)
      }
    } catch {
      failed++
      log.error('Falha ao preparar uma busca de alerta.')
    }
  }
  const times = await store.syncTimes()
  for (const [sourceId, searches] of bySource) {
    if (!sourceIsFresh(store, sourceId, times, since)) continue
    let index
    try {
      const snapshot = await store.read([sourceId])
      const savedTimes = Object.fromEntries(Object.values(snapshot?.sources ?? {}).map(source => [source.id, source.syncedAt]))
      if (!sourceIsFresh(store, sourceId, savedTimes, since)) throw new Error('Cópia indisponível.')
      const { items, ...source } = store.sourceCatalog(snapshot, sourceId)
      index = indexPanelCatalog({ sources: [source], items: items.map(item => ({ ...item, sourceId })) })
    } catch {
      failed++
      log.error(`Falha ao ler a fonte ${sourceId} para os alertas.`)
      continue
    }
    for (const run of searches) {
      try {
        const matches = searchPanel(index, { query: run.query, openOnly: Boolean(run.alert.open_only) }, now)
        for (const match of matches) {
          run.results.set(JSON.stringify([sourceId, match.item.id]), { item: match.item, source: match.source })
        }
        run.checked.add(sourceId)
      } catch {
        failed++
        run.failed = true
        log.error('Falha ao executar uma busca de alerta.')
      }
    }
  }
  let matches = 0
  for (const { alert, results, checked, failed: searchFailed } of runs) {
    if (!checked.size || searchFailed) continue
    try {
      matches += await alerts.stage(alert, day, checked, results, found => emailBody(alert, found, baseUrl))
    } catch {
      failed++
      log.error('Falha ao salvar o resultado de uma busca de alerta.')
    }
  }
  return { matches, failed }
}

function retryable(error) {
  // An unanswered DATA command may already have been accepted by the SMTP server.
  return (error?.responseCode >= 400 && error.responseCode < 500) ||
    (['CONN', 'EHLO', 'HELO', 'STARTTLS', 'MAIL FROM', 'RCPT TO'].includes(error?.command) &&
      ['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS'].includes(error?.code))
}

export async function deliverAlerts({ alerts, send, day, alertId, canSend = () => true, log = console }) {
  if (!send) return 0
  let sent = 0
  for (const id of await alerts.pending(day, Date.now(), alertId)) {
    if (!canSend()) break
    const mail = await alerts.claim(id, day, Date.now())
    if (!mail) continue
    try {
      await send({ kind: 'notification', email: mail.email, subject: 'Novas oportunidades no Radar', text: mail.body })
    } catch (error) {
      if (retryable(error)) {
        await alerts.finish(id, day, 'mail-retry', Date.now() + 5 * 60_000)
        log.error('Falha temporária no SMTP. O Radar tentará novamente na janela noturna.')
      } else if (error?.responseCode >= 500 || ['EAUTH', 'EENVELOPE'].includes(error?.code)) {
        await alerts.finish(id, day, 'mail-rejected', Date.now() + 60 * 60_000)
        log.error('O SMTP recusou o alerta. Verifique a configuração de e-mail.')
      } else {
        await alerts.record(day, 'mail-uncertain')
        log.error('Entrega SMTP incerta. O Radar não repetirá o envio para evitar uma duplicata.')
      }
      continue
    }
    sent++
    await alerts.finish(id, day, 'mail-accepted')
  }
  return sent
}

async function refreshCatalog(store, since, active, log) {
  const ids = store.listSources().map(source => source.id)
  for (let pass = 0; pass < 2 && active(); pass++) {
    const times = await store.syncTimes()
    const missing = ids.filter(id => !sourceIsFresh(store, id, times, since))
    for (const id of missing) {
      if (!active()) break
      try {
        const { failures } = await store.sync(id)
        for (const { id: failedId } of failures) log.error(`Falha na coleta noturna de ${failedId}.`)
      } catch {
        log.error(`Falha ao salvar a coleta noturna de ${id}.`)
      }
    }
  }
  const times = await store.syncTimes()
  const missing = ids.filter(id => !sourceIsFresh(store, id, times, since))
  return { fresh: ids.length - missing.length, missing }
}

export function scheduleAlerts({ store, alerts, send, baseUrl, log = console }) {
  let stopped = false
  let running
  let completed
  if (!send) log.error('SMTP indisponível. O Radar fará as coletas noturnas e aguardará configuração para enviar alertas.')

  async function run(night) {
    const { day, start } = night
    let hasLease = true
    const active = () => {
      const current = nightAt(new Date())
      return !stopped && hasLease && current.active && current.day === day
    }
    const owner = day !== completed && await alerts.startNight(day)
    if (owner) {
      const heartbeat = setInterval(() => {
        alerts.renewNight(day, owner).then(result => { hasLease &&= Boolean(result.changes) }).catch(() => { hasLease = false })
      }, 60_000)
      let done = false
      try {
        await alerts.pruneHealth(new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10))
        const collectUntil = Date.parse(start) + 45 * 60_000
        const collection = await refreshCatalog(store, start, () => active() && Date.now() < collectUntil, log)
        await alerts.record(day, 'collection', collection)
        if (active()) {
          const result = await evaluateAlerts({ store, alerts, day, since: start, now: new Date(), baseUrl, log })
          await alerts.record(day, 'searches', result)
          if (!send) await alerts.record(day, 'mail-unconfigured')
          done = !result.failed
          if (done) completed = day
        }
      } finally {
        clearInterval(heartbeat)
        await alerts.endNight(day, owner, done)
      }
    }
    await deliverAlerts({ alerts, send, day, canSend: active, log })
  }

  function tick() {
    const night = nightAt(new Date())
    if (!running && night.active) {
      running = run(night).catch(() => log.error('Falha na rotina noturna do Radar. A execução será retomada na janela atual.'))
        .finally(() => { running = undefined })
    }
  }

  const timer = setInterval(tick, 60_000)
  tick()
  return async () => {
    stopped = true
    clearInterval(timer)
    await running
  }
}
