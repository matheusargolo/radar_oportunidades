import { gzipSync, gunzipSync } from 'node:zlib'
import { database } from './database.js'
import { updateIdentity, validateIdentity } from './opportunity-identity.js'
import { translateSource } from './opportunity-translation.js'

const chunkSize = 96 * 1024
const identityKey = '@opportunity-identity'
const capturePrefix = '@capture:'

export function sqliteCatalog(options) {
  const db = database(options)
  let initialized

  function ready() {
    initialized ??= db.batch([
      'CREATE TABLE IF NOT EXISTS radar_catalog (source_id TEXT PRIMARY KEY, synced_at TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS radar_catalog_chunks (source_id TEXT NOT NULL, part INTEGER NOT NULL, payload BLOB NOT NULL, PRIMARY KEY (source_id, part))',
      'CREATE TABLE IF NOT EXISTS radar_catalog_capture (source_id TEXT PRIMARY KEY, capture_id TEXT NOT NULL)',
    ]).catch(error => {
      initialized = null
      throw error
    })
    return initialized
  }

  async function readRows(db, ids) {
    const filter = ids ? 'source_id IN (' + [identityKey, ...ids].map(() => '?').join(',') + ')' : "source_id NOT LIKE '@capture:%'"
    const rows = await db.all('SELECT source_id, payload FROM radar_catalog_chunks WHERE ' + filter + ' ORDER BY source_id, part',
      ...(ids ? [identityKey, ...ids] : []))
    const chunks = new Map()
    for (const row of rows) {
      if (!chunks.has(row.source_id)) chunks.set(row.source_id, [])
      chunks.get(row.source_id).push(Buffer.from(row.payload))
    }
    const decoded = new Map([...chunks].map(([id, parts]) => [id, JSON.parse(gunzipSync(Buffer.concat(parts)).toString('utf8'))]))
    const opportunityIdentity = decoded.get(identityKey)
    decoded.delete(identityKey)
    return { version: 2, sources: Object.fromEntries(decoded), opportunityIdentity }
  }

  async function read(ids) {
    await ready()
    if (ids?.length === 0) return null
    const snapshot = await readRows(db, ids)
    if (!Object.keys(snapshot.sources).length) return null
    if (!snapshot.opportunityIdentity) {
      const all = ids ? await readRows(db) : snapshot
      snapshot.opportunityIdentity = all.opportunityIdentity ?? updateIdentity(null, Object.values(all.sources).map(translateSource))
    }
    return snapshot
  }

  async function readIdentity() {
    await ready()
    return (await readRows(db, [])).opportunityIdentity ?? (await read())?.opportunityIdentity
  }

  function writeChunks(id, data) {
    const compressed = gzipSync(JSON.stringify(data))
    const statements = [{ sql: 'DELETE FROM radar_catalog_chunks WHERE source_id=?', args: [id] }]
    for (let offset = 0; offset < compressed.length; offset += chunkSize) {
      statements.push({
        sql: 'INSERT INTO radar_catalog_chunks VALUES (?, ?, ?)',
        args: [id, offset / chunkSize, compressed.subarray(offset, offset + chunkSize)],
      })
    }
    return statements
  }

  async function stage(source) {
    await ready()
    await db.batch([...writeChunks(capturePrefix + source.id, source), {
      sql: 'INSERT INTO radar_catalog_capture VALUES (?, ?) ON CONFLICT(source_id) DO UPDATE SET capture_id=excluded.capture_id',
      args: [source.id, source.captureId],
    }])
  }

  async function write(sources, imported) {
    await ready()
    await db.transaction(async tx => {
      const { opportunityIdentity } = await readRows(tx, [])
      const previous = opportunityIdentity ?? updateIdentity(null, Object.values((await readRows(tx)).sources).map(translateSource))
      const identity = imported ? validateIdentity({
        version: 1,
        ...previous,
        entries: { ...imported.entries, ...previous.entries },
        redirects: { ...imported.redirects, ...previous.redirects },
      }) : previous
      const accepted = []
      for (const source of sources) {
        if (source.captureId) {
          const { changes } = await tx.run('DELETE FROM radar_catalog_capture WHERE source_id=? AND capture_id=?', source.id, source.captureId)
          if (changes) await tx.run('DELETE FROM radar_catalog_chunks WHERE source_id=?', capturePrefix + source.id)
        }
        const saved = await tx.get('SELECT synced_at FROM radar_catalog WHERE source_id=?', source.id)
        if (saved?.synced_at > source.syncedAt) continue
        accepted.push(source)
        await tx.batch(writeChunks(source.id, source))
        await tx.run('INSERT INTO radar_catalog VALUES (?, ?) ON CONFLICT(source_id) DO UPDATE SET synced_at=excluded.synced_at',
          source.id, source.syncedAt)
      }
      await tx.batch(writeChunks(identityKey, updateIdentity(identity, accepted)))
    })
  }

  async function syncTimes() {
    await ready()
    return Object.fromEntries((await db.all('SELECT source_id, synced_at FROM radar_catalog'))
      .map(row => [row.source_id, row.synced_at]))
  }

  return { ready, read, readIdentity, write, stage, syncTimes, close: db.close }
}
