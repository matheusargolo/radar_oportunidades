import { randomUUID } from 'node:crypto'
import { compilePanelQuery, maxQueryLength } from './opportunity-search.js'

export const alertLimit = 10
const leaseMs = 6 * 60_000

export const alertSchema = [
  `CREATE TABLE IF NOT EXISTS radar_alerts (
    id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    query TEXT NOT NULL, source_id TEXT NOT NULL, open_only INTEGER NOT NULL,
    created_at INTEGER NOT NULL, last_run TEXT,
    UNIQUE (user_id, query, source_id, open_only)
  )`,
  `CREATE TABLE IF NOT EXISTS radar_alert_seen (
    alert_id TEXT NOT NULL REFERENCES radar_alerts(id) ON DELETE CASCADE,
    opportunity_key TEXT NOT NULL, PRIMARY KEY (alert_id, opportunity_key)
  )`,
  `CREATE TABLE IF NOT EXISTS radar_alert_coverage (
    alert_id TEXT NOT NULL REFERENCES radar_alerts(id) ON DELETE CASCADE,
    source_id TEXT NOT NULL, PRIMARY KEY (alert_id, source_id)
  )`,
  `CREATE TABLE IF NOT EXISTS radar_alert_mail (
    alert_id TEXT PRIMARY KEY REFERENCES radar_alerts(id) ON DELETE CASCADE,
    day TEXT NOT NULL, source_ids TEXT, opportunity_keys TEXT NOT NULL, body TEXT NOT NULL, html TEXT,
    state TEXT NOT NULL DEFAULT 'pending', retry_at INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS radar_alert_nights (
    day TEXT PRIMARY KEY, owner TEXT NOT NULL, lease_until INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS radar_alert_batches (
    id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day TEXT NOT NULL, opportunity_keys TEXT NOT NULL, state TEXT NOT NULL, source_id TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS radar_alert_notified (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    opportunity_key TEXT NOT NULL, delivery_id TEXT, PRIMARY KEY (user_id, opportunity_key)
  )`,
  `CREATE TABLE IF NOT EXISTS radar_alert_health (
    id INTEGER PRIMARY KEY, day TEXT NOT NULL, at TEXT NOT NULL, event TEXT NOT NULL, detail TEXT NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS radar_alert_health_by_day ON radar_alert_health (day, id)',
]

function publicAlert(row) {
  return { id: row.id, query: row.query, sourceId: row.source_id, openOnly: Boolean(row.open_only) }
}

function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode })
}

export function alertRepository(db) {
  const list = async userId => (await db.all(`
    SELECT * FROM radar_alerts WHERE user_id=? AND query<>'' ORDER BY created_at, id`, userId)).map(publicAlert)

  // Saved searches require a non-empty query. A follow reuses the queue with an empty query and a specific source.
  const follows = async userId => (await db.all(`SELECT source_id FROM radar_alerts
    WHERE user_id=? AND query='' ORDER BY source_id`, userId)).map(row => row.source_id)

  async function follow(userId, sourceId, covered, createdAt) {
    await db.transaction(async tx => {
      const user = await tx.get('SELECT id FROM users WHERE id=? AND disabled=0 AND approved=1', userId)
      if (!user) fail('Conta indisponível.', 403)
      const row = await tx.get(`INSERT INTO radar_alerts (id, user_id, query, source_id, open_only, created_at)
        VALUES (?, ?, '', ?, 0, ?) ON CONFLICT DO NOTHING RETURNING id`, randomUUID(), userId, sourceId, createdAt)
      if (row) await tx.run('INSERT INTO radar_alert_coverage SELECT ?, value FROM json_each(?)', row.id, JSON.stringify(covered))
    })
  }

  async function add(userId, { query, sourceId = '', openOnly = true }, availableSources) {
    if (typeof query !== 'string' || !query.trim() || query.length > maxQueryLength) fail('Informe uma busca válida.')
    if (typeof sourceId !== 'string' || typeof openOnly !== 'boolean') fail('Revise os filtros da busca.')
    query = query.trim()
    try { compilePanelQuery(query) } catch (error) { fail(error.message) }

    return db.transaction(async tx => {
      const user = await tx.get('SELECT source_ids FROM users WHERE id=? AND disabled=0 AND approved=1', userId)
      if (!user) fail('Conta indisponível.', 403)
      const ids = availableSources(user.source_ids)
      if (!ids.length || (sourceId && !ids.includes(sourceId))) fail('Escolha uma fonte do seu perfil.')
      const existing = await tx.get(`SELECT * FROM radar_alerts
        WHERE user_id=? AND query=? AND source_id=? AND open_only=?`, userId, query, sourceId, Number(openOnly))
      if (existing) return publicAlert(existing)
      const { total } = await tx.get("SELECT count(*) AS total FROM radar_alerts WHERE user_id=? AND query<>''", userId)
      if (total >= alertLimit) fail('Remova uma busca para cadastrar outra. O limite é de 10.', 409)
      const id = randomUUID()
      await tx.run(`INSERT INTO radar_alerts (id, user_id, query, source_id, open_only, created_at)
        VALUES (?, ?, ?, ?, ?, ?)`, id, userId, query, sourceId, Number(openOnly), Date.now())
      return { id, query, sourceId, openOnly }
    })
  }

  async function due(day, alertId = null) {
    return db.all(`SELECT a.*, u.source_ids FROM radar_alerts a JOIN users u ON u.id=a.user_id
      WHERE u.disabled=0 AND u.approved=1 AND (a.last_run IS NULL OR a.last_run < ?)
        AND NOT EXISTS (SELECT 1 FROM radar_alert_mail m WHERE m.alert_id=a.id)
        AND (? IS NULL OR a.id=?) ORDER BY (a.query='') DESC, a.created_at, a.id`, day, alertId, alertId)
  }

  async function stage(alert, day, sources, results, compose, aliases = [], complete = true) {
    return db.transaction(async tx => {
      const updated = await tx.run(`UPDATE radar_alerts SET last_run=? WHERE id=?
        AND (last_run IS NULL OR last_run < ?) AND NOT EXISTS (SELECT 1 FROM radar_alert_mail m WHERE m.alert_id=radar_alerts.id) AND EXISTS (
          SELECT 1 FROM users WHERE id=radar_alerts.user_id AND disabled=0 AND approved=1
            AND (radar_alerts.query='' OR source_ids IS ?)
        )`, complete ? day : alert.last_run ?? null, alert.id, day, alert.source_ids)
      if (!updated.changes) return 0
      const covered = await tx.all('SELECT source_id FROM radar_alert_coverage WHERE alert_id=?', alert.id)
      const previous = new Set(covered.map(row => row.source_id))
      const added = [...sources].filter(id => !previous.has(id))
      if (added.length) {
        await tx.run(`INSERT INTO radar_alert_coverage SELECT ?, value FROM json_each(?)`, alert.id, JSON.stringify(added))
      }
      if ((previous.size || !alert.query) && added.length) {
        // Discovering a source for the first time cannot establish when its existing items appeared.
        const baseline = [...results].filter(([, result]) =>
          !(result.coverageIds ?? result.item?.sourceIds ?? [result.source.id]).some(id => previous.has(id))).map(([key]) => key)
        if (baseline.length) {
          await tx.run(`INSERT OR IGNORE INTO radar_alert_seen SELECT ?, value FROM json_each(?)`,
            alert.id, JSON.stringify(baseline))
        }
      }
      if (!results.size) return 0
      const unseen = await tx.all(`WITH excluded(key) AS (
          SELECT opportunity_key FROM radar_alert_seen WHERE alert_id=?
          UNION SELECT opportunity_key FROM radar_alert_notified WHERE user_id=?
          UNION SELECT k.value FROM radar_alert_mail m JOIN radar_alerts a ON a.id=m.alert_id,
            json_each(m.opportunity_keys) k WHERE a.user_id=?
        )
        SELECT candidates.value AS key FROM json_each(?) candidates
        WHERE candidates.value NOT IN (SELECT key FROM excluded)
          AND candidates.value NOT IN (SELECT json_extract(a.value, '$[1]')
            FROM json_each(?) a JOIN excluded ON excluded.key=json_extract(a.value, '$[0]'))`,
      alert.id, alert.user_id, alert.user_id, JSON.stringify([...results.keys()]), JSON.stringify(aliases))
      if (!unseen.length) return 0
      const keys = unseen.map(row => row.key)
      const batchId = randomUUID()
      const { text, html } = compose(keys.map(key => results.get(key)), batchId)
      await tx.run('INSERT INTO radar_alert_batches (id, user_id, day, opportunity_keys, state, source_id) VALUES (?, ?, ?, ?, ?, ?)',
        batchId, alert.user_id, day, JSON.stringify(keys), 'pending', alert.query ? null : alert.source_id)
      await tx.run(`INSERT INTO radar_alert_mail (alert_id, day, source_ids, opportunity_keys, body, html, batch_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)`, alert.id, day, alert.source_ids, JSON.stringify(keys), text, html, batchId)
      return keys.length
    })
  }

  const pending = async (day, now, alertId = null) => (await db.all(`SELECT alert_id FROM radar_alert_mail
    WHERE day<=? AND state='pending' AND retry_at<=? AND (? IS NULL OR alert_id=?)
    ORDER BY day, alert_id`,
  day, now, alertId, alertId)).map(row => row.alert_id)

  async function claim(id, day, now) {
    return db.transaction(async tx => {
      const row = await tx.get(`SELECT m.body, m.html, m.day, m.batch_id, m.opportunity_keys, u.login AS email,
        u.source_ids, a.source_id, a.open_only, a.query, a.user_id, a.created_at
        FROM radar_alert_mail m
        JOIN radar_alerts a ON a.id=m.alert_id JOIN users u ON u.id=a.user_id
        WHERE m.alert_id=? AND m.day<=? AND m.state='pending' AND m.retry_at<=?
          AND u.approved=1 AND u.disabled=0 AND (a.query='' OR u.source_ids IS m.source_ids)`, id, day, now)
      if (!row) return null
      await tx.run("UPDATE radar_alert_mail SET state='sending', retry_at=? WHERE alert_id=?", now, id)
      if (row.batch_id) await tx.run("UPDATE radar_alert_batches SET state='sending' WHERE id=?", row.batch_id)
      await tx.run(`INSERT OR IGNORE INTO radar_alert_seen (alert_id, opportunity_key)
        SELECT ?, value FROM json_each(?)`, id, row.opportunity_keys)
      await tx.run(`INSERT OR IGNORE INTO radar_alert_notified (user_id, opportunity_key, delivery_id)
        SELECT ?, value, ? FROM json_each(?)`, row.user_id, row.batch_id ?? id, row.opportunity_keys)
      return row
    })
  }

  async function trimClaim(id, day, keys) {
    await db.transaction(async tx => {
      const original = await tx.get("SELECT opportunity_keys, batch_id FROM radar_alert_mail WHERE alert_id=? AND day=? AND state='sending'", id, day)
      if (!original) return
      const kept = new Set(keys)
      const removed = JSON.parse(original.opportunity_keys).filter(key => !kept.has(key))
      await tx.run('DELETE FROM radar_alert_seen WHERE alert_id=? AND opportunity_key IN (SELECT value FROM json_each(?))',
        id, JSON.stringify(removed))
      await tx.run('DELETE FROM radar_alert_notified WHERE delivery_id=? AND opportunity_key IN (SELECT value FROM json_each(?))',
        original.batch_id ?? id, JSON.stringify(removed))
      await tx.run("UPDATE radar_alert_mail SET opportunity_keys=? WHERE alert_id=? AND day=? AND state='sending'",
        JSON.stringify(keys), id, day)
      if (original.batch_id) await tx.run('UPDATE radar_alert_batches SET opportunity_keys=? WHERE id=?', JSON.stringify(keys), original.batch_id)
    })
  }

  async function cancelUnavailable(day) {
    await db.transaction(async tx => {
      await tx.run(`UPDATE radar_alert_batches SET state='mail-uncertain' WHERE id IN (
        SELECT batch_id FROM radar_alert_mail WHERE day<? AND state='sending')`, day)
      const interrupted = await tx.run("DELETE FROM radar_alert_mail WHERE day<? AND state='sending'", day)
      if (interrupted.changes) await recordEvent(tx, day, 'mail-uncertain', { count: interrupted.changes })
      const { changes } = await tx.run(`DELETE FROM radar_alert_mail WHERE state='pending' AND NOT EXISTS (
        SELECT 1 FROM radar_alerts a JOIN users u ON u.id=a.user_id WHERE a.id=radar_alert_mail.alert_id
          AND u.disabled=0 AND u.approved=1 AND (a.query='' OR u.source_ids IS radar_alert_mail.source_ids))`)
      if (changes) await recordEvent(tx, day, 'mail-cancelled', { count: changes })
      await tx.run(`UPDATE radar_alert_batches SET state='mail-cancelled' WHERE state IN ('pending','mail-retry','mail-rejected')
        AND NOT EXISTS (SELECT 1 FROM radar_alert_mail WHERE batch_id=radar_alert_batches.id)`)
    })
  }

  const recordEvent = (tx, day, event, detail = {}) => tx.run(`INSERT INTO radar_alert_health (day, at, event, detail)
    VALUES (?, ?, ?, ?)`, day, new Date().toISOString(), event, JSON.stringify(detail))

  async function finish(id, day, event, retryAt, eventDay = day) {
    await db.transaction(async tx => {
      const batch = await tx.get("SELECT batch_id FROM radar_alert_mail WHERE alert_id=? AND day=? AND state='sending'", id, day)
      if (batch?.batch_id) await tx.run('UPDATE radar_alert_batches SET state=? WHERE id=?', event, batch.batch_id)
      if (!retryAt) {
        await tx.run("DELETE FROM radar_alert_mail WHERE alert_id=? AND day=? AND state='sending'", id, day)
      } else {
        const row = await tx.get(`UPDATE radar_alert_mail SET state='pending', retry_at=?
          WHERE alert_id=? AND day=? AND state='sending' RETURNING opportunity_keys`, retryAt, id, day)
        if (row) {
          await tx.run(`DELETE FROM radar_alert_seen WHERE alert_id=?
            AND opportunity_key IN (SELECT value FROM json_each(?))`, id, row.opportunity_keys)
        }
        if (batch) await tx.run('DELETE FROM radar_alert_notified WHERE delivery_id=?', batch.batch_id ?? id)
      }
      await recordEvent(tx, eventDay, event)
    })
  }

  async function startNight(day) {
    const now = Date.now()
    const owner = randomUUID()
    return (await db.get(`INSERT INTO radar_alert_nights (day, owner, lease_until) VALUES (?, ?, ?)
      ON CONFLICT(day) DO UPDATE SET owner=excluded.owner, lease_until=excluded.lease_until
      WHERE radar_alert_nights.done=0 AND radar_alert_nights.lease_until<=? RETURNING owner`,
    day, owner, now + leaseMs, now))?.owner
  }

  async function health(day, emailEnabled, detailed = false) {
    const night = await db.get('SELECT done FROM radar_alert_nights WHERE day=?', day)
    const lastCompletedNight = (await db.get('SELECT MAX(day) AS day FROM radar_alert_nights WHERE done=1'))?.day ?? null
    const collection = await db.get(`SELECT detail FROM radar_alert_health
      WHERE day=? AND event='collection' ORDER BY id DESC LIMIT 1`, day)
    const cutoff = Date.now() - 2 * 60_000
    const mail = await db.get(`SELECT
      EXISTS (SELECT 1 FROM radar_alert_mail m JOIN radar_alerts a ON a.id=m.alert_id
        JOIN users u ON u.id=a.user_id WHERE m.day<=? AND u.approved=1 AND u.disabled=0
        AND (a.query='' OR u.source_ids IS m.source_ids) AND (m.state='pending' OR m.retry_at>?)) AS pending,
      (EXISTS (SELECT 1 FROM radar_alert_mail WHERE day<=? AND state='sending' AND retry_at<=?)
        OR EXISTS (SELECT 1 FROM radar_alert_health WHERE day=? AND event='mail-uncertain')) AS uncertain,
      EXISTS (SELECT 1 FROM radar_alert_health WHERE day=? AND event='mail-accepted') AS accepted`,
    day, cutoff, day, cutoff, day, day)
    const data = {
      day,
      lastCompletedNight,
      status: night?.done ? 'complete' : night ? 'incomplete' : 'waiting',
      collection: collection ? (JSON.parse(collection.detail).missing.length ? 'partial' : 'complete') : 'waiting',
      email: !emailEnabled ? 'unconfigured' : mail.uncertain ? 'uncertain' : mail.pending ? 'pending' : mail.accepted ? 'accepted' : 'idle',
    }
    if (detailed) {
      data.events = (await db.all(`SELECT at, event, detail FROM radar_alert_health
        WHERE day=? ORDER BY id DESC LIMIT 500`, day)).map(row => ({ ...row, detail: JSON.parse(row.detail) }))
    }
    return data
  }

  return {
    list, add, follows, follow, due, stage, pending, claim, trimClaim, cancelUnavailable, finish, startNight, health,
    record: (day, event, detail) => recordEvent(db, day, event, detail),
    batch: (userId, id) => db.get('SELECT day, state, opportunity_keys, source_id FROM radar_alert_batches WHERE user_id=? AND id=?', userId, id),
    pruneHealth: since => db.transaction(async tx => {
      await tx.run('DELETE FROM radar_alert_health WHERE day < ?', since)
      await tx.run('DELETE FROM radar_alert_nights WHERE day < ?', since)
      await tx.run(`DELETE FROM radar_alert_batches WHERE day < ? AND NOT EXISTS (
        SELECT 1 FROM radar_alert_mail WHERE batch_id=radar_alert_batches.id)`, since)
    }),
    remove: (userId, id) => db.run("DELETE FROM radar_alerts WHERE user_id=? AND id=? AND query<>''", userId, id),
    unfollow: (userId, sourceId) => db.run("DELETE FROM radar_alerts WHERE user_id=? AND source_id=? AND query=''", userId, sourceId),
    renewNight: (day, owner) => db.run('UPDATE radar_alert_nights SET lease_until=? WHERE day=? AND owner=? AND done=0',
      Date.now() + leaseMs, day, owner),
    endNight: (day, owner, done) => db.run('UPDATE radar_alert_nights SET done=?, lease_until=0 WHERE day=? AND owner=?',
      Number(done), day, owner),
  }
}
