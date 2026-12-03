import { alertIdentity } from './opportunity-catalog.js'
import { alertMessage } from './alert-message.js'
import { compilePanelQuery, indexPanelCatalog, searchPanel } from './opportunity-search.js'

const zone = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})
const runHour = 21
const recoveryHour = 22

export function nightAt(now) {
  const parts = Object.fromEntries(zone.formatToParts(now).map(({ type, value }) => [type, value]))
  const day = [parts.year, parts.month, parts.day].join('-')
  const hour = Number(parts.hour)
  const active = hour === runHour || hour === recoveryHour
  const elapsed = (active ? hour - runHour : 0) * 3600 + Number(parts.minute) * 60 + Number(parts.second)
  const start = new Date(now.getTime() - elapsed * 1000 - now.getUTCMilliseconds())
  return { day, start: start.toISOString(), active }
}

export function alertSources(store, saved) {
  const available = new Set(store.listSources().map(source => source.id))
  const ids = saved === null ? [] : JSON.parse(saved)
  return [...new Set(ids.map(store.publicSourceId).filter(id => available.has(id)))]
}

function sourceIsFresh(store, sourceId, times, since) {
  return store.collectorIds([sourceId]).every(id => typeof times[id] === 'string' && times[id] >= since)
}

export async function evaluateAlerts({ store, alerts, day, since, now, baseUrl, alertId, log = console }) {
  const runs = []
  const names = new Map(store.listSources().map(source => [source.id, source.name]))
  let failed = 0
  for (const alert of await alerts.due(day, alertId)) {
    try {
      const ids = alertSources(store, alert.source_ids).filter(id => !alert.source_id || id === alert.source_id)
      runs.push({ alert, ids, query: compilePanelQuery(alert.query) })
    } catch {
      failed++
      log.error('Falha ao preparar uma busca de alerta.')
    }
  }
  const times = await store.syncTimes()
  const fresh = [...new Set(runs.flatMap(run => run.ids))].filter(id =>
    store.collectorIds([id]).some(portal => times[portal] >= since))
  if (!fresh.length) return { matches: 0, failed }
  const snapshot = await store.read(fresh)
  const savedTimes = Object.fromEntries(Object.values(snapshot?.sources ?? {}).map(source => [source.id, source.syncedAt]))
  const aliases = new Map()
  for (const [legacy, id] of Object.entries(alertIdentity(snapshot))) {
    if (!aliases.has(id)) aliases.set(id, [])
    aliases.get(id).push([legacy, id])
  }
  const indexes = new Map()
  let matches = 0
  for (const { alert, ids, query } of runs) {
    const portals = store.collectorIds(ids).filter(id => savedTimes[id] >= since).sort()
    const covered = new Set(portals)
    const checked = ids.filter(id => store.collectorIds([id]).some(portal => covered.has(portal)))
    if (!checked.length) continue
    try {
      const key = JSON.stringify(portals)
      if (!indexes.has(key)) {
        const scoped = { ...snapshot, sources: Object.fromEntries(portals.map(id => [id, snapshot.sources[id]])) }
        indexes.set(key, indexPanelCatalog(store.opportunities(scoped, checked)))
      }
      const matchesForAlert = searchPanel(indexes.get(key), { query, openOnly: Boolean(alert.open_only) }, now)
      const results = new Map(matchesForAlert.map(match => [match.item.id,
        { ...match, coverageIds: match.item.origins.flatMap(origin => [origin.collectorId, origin.sourceId]) }]))
      matches += await alerts.stage(alert, day, covered, results, (found, batchId) => alertMessage({
        alert, results: found, baseUrl, day, batchId,
        checkedNames: checked.map(id => names.get(id)),
        skippedNames: ids.filter(id => !sourceIsFresh(store, id, savedTimes, since)).map(id => names.get(id)),
      }), [...results.keys()].flatMap(id => aliases.get(id) ?? []), ids.every(id => sourceIsFresh(store, id, savedTimes, since)))
    } catch {
      failed++
      log.error('Falha ao processar uma busca de alerta.')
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

export async function deliverAlerts({ alerts, send, day, alertId, canSend = () => true, refresh, log = console }) {
  if (!send) return 0
  let sent = 0
  for (const id of await alerts.pending(day, Date.now(), alertId)) {
    if (!canSend()) break
    const mail = await alerts.claim(id, day, Date.now())
    if (!mail) continue
    const queuedDay = mail.day
    if (refresh && queuedDay < day) {
      let current
      try {
        current = await refresh(mail)
      } catch {
        await alerts.finish(id, queuedDay, 'mail-retry', Date.now() + 5 * 60_000, day)
        continue
      }
      const originalKeys = JSON.parse(mail.opportunity_keys)
      if (current.keys.length !== originalKeys.length) await alerts.trimClaim(id, queuedDay, current.keys)
      if (!current.keys.length) {
        await alerts.finish(id, queuedDay, 'mail-cancelled', undefined, day)
        continue
      }
      Object.assign(mail, current.message)
    }
    try {
      await send({ kind: 'notification', email: mail.email, subject: 'Novas oportunidades no Radar', text: mail.body, html: mail.html })
    } catch (error) {
      if (retryable(error)) {
        await alerts.finish(id, queuedDay, 'mail-retry', Date.now() + 5 * 60_000, day)
        log.error('Falha temporária no SMTP. O Radar tentará novamente na janela noturna.')
      } else if (error?.responseCode >= 500 || ['EAUTH', 'EENVELOPE'].includes(error?.code)) {
        await alerts.finish(id, queuedDay, 'mail-rejected', Date.now() + 60 * 60_000, day)
        log.error('O SMTP recusou o alerta. Verifique a configuração de e-mail.')
      } else {
        await alerts.finish(id, queuedDay, 'mail-uncertain', undefined, day)
        log.error('Entrega SMTP incerta. O Radar não repetirá o envio para evitar uma duplicata.')
      }
      continue
    }
    sent++
    await alerts.finish(id, queuedDay, 'mail-accepted', undefined, day)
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
      const started = Date.now()
      try {
        const { failures } = await store.sync(id)
        for (const { id: failedId } of failures) log.error(`Falha na coleta noturna de ${failedId}.`)
        await log.portal(id, { durationMs: Date.now() - started, failed: failures.map(failure => failure.id) })
      } catch {
        log.error(`Falha ao salvar a coleta noturna de ${id}.`)
        await log.portal(id, { durationMs: Date.now() - started, failed: [id] })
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

  async function refreshMail(mail, day, since) {
    const ids = alertSources(store, mail.source_ids).filter(id => !mail.source_id || id === mail.source_id)
    if (!ids.length) return { keys: [] }
    const snapshot = await store.read(ids)
    const times = Object.fromEntries(Object.values(snapshot?.sources ?? {}).map(source => [source.id, source.syncedAt]))
    if (!ids.every(id => sourceIsFresh(store, id, times, since))) throw new Error('Cobertura pendente.')
    const catalog = store.opportunities(snapshot, ids)
    const aliases = alertIdentity(snapshot)
    const matches = new Map(searchPanel(indexPanelCatalog(catalog), {
      query: compilePanelQuery(mail.query), openOnly: Boolean(mail.open_only),
    }).map(result => [result.item.id, result]))
    const keys = JSON.parse(mail.opportunity_keys).filter(key => matches.has(aliases[key] ?? key))
    if (!keys.length) return { keys }
    const results = [...new Set(keys.map(key => aliases[key] ?? key))].map(id => matches.get(id))
    const { text, html } = alertMessage({ alert: mail, results, baseUrl, day, batchId: mail.batch_id,
      checkedNames: catalog.sources.map(source => source.name), skippedNames: [] })
    return { keys, message: { body: text, html } }
  }

  async function run(night) {
    const { day, start } = night
    let hasLease = true
    const active = () => {
      const current = nightAt(new Date())
      return !stopped && hasLease && current.active && current.day === day
    }
    const owner = day !== completed && await alerts.startNight(day)
    const mail = { alerts, send, day, canSend: active, refresh: value => refreshMail(value, day, start), log }
    await alerts.cancelUnavailable(day)
    if (owner) {
      const heartbeat = setInterval(() => {
        alerts.renewNight(day, owner).then(result => { hasLease &&= Boolean(result.changes) }).catch(() => { hasLease = false })
      }, 60_000)
      let done = false
      try {
        await alerts.pruneHealth(new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10))
        const startMs = Date.parse(start)
        const collectUntil = startMs + (Date.now() >= startMs + 60 * 60_000 ? 100 : 45) * 60_000
        const collection = await refreshCatalog(store, start, () => active() && Date.now() < collectUntil, {
          error: message => log.error(message),
          portal: (source, result) => alerts.record(day, 'portal-collection', { source, ...result }),
        })
        await alerts.record(day, 'collection', collection)
        if (active()) {
          await deliverAlerts(mail)
          const result = await evaluateAlerts({ store, alerts, day, since: start, now: new Date(), baseUrl, log })
          await alerts.record(day, 'searches', result)
          if (!send) await alerts.record(day, 'mail-unconfigured')
          done = !result.failed && (!collection.missing.length || Date.now() >= collectUntil)
          if (done) completed = day
        }
      } finally {
        clearInterval(heartbeat)
        await alerts.endNight(day, owner, done)
      }
    }
    await deliverAlerts(mail)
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
