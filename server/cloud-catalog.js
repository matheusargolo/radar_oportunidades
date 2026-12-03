import { gzipSync, gunzipSync } from 'node:zlib'
import { database } from './database.js'

const chunkSize = 96 * 1024

export function cloudCatalog(options) {
  const db = database(options)
  let initialized

  function ready() {
    initialized ??= db.batch([
      'CREATE TABLE IF NOT EXISTS radar_catalog (source_id TEXT PRIMARY KEY, synced_at TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS radar_catalog_chunks (source_id TEXT NOT NULL, part INTEGER NOT NULL, payload BLOB NOT NULL, PRIMARY KEY (source_id, part))',
    ]).catch(error => {
      initialized = null
      throw error
    })
    return initialized
  }

  async function read(ids) {
    await ready()
    if (ids?.length === 0) return null
    const filter = ids ? ' WHERE source_id IN (' + ids.map(() => '?').join(',') + ')' : ''
    const rows = await db.all('SELECT source_id, payload FROM radar_catalog_chunks' + filter + ' ORDER BY source_id, part', ...(ids ?? []))
    if (!rows.length) return null
    const chunks = new Map()
    for (const row of rows) {
      if (!chunks.has(row.source_id)) chunks.set(row.source_id, [])
      chunks.get(row.source_id).push(Buffer.from(row.payload))
    }
    return {
      version: 2,
      sources: Object.fromEntries([...chunks].map(([id, parts]) => [id, JSON.parse(gunzipSync(Buffer.concat(parts)).toString('utf8'))])),
    }
  }

  async function write(sources) {
    await ready()
    for (const source of sources) {
      const compressed = gzipSync(JSON.stringify(source))
      const noNewerSnapshot = 'NOT EXISTS (SELECT 1 FROM radar_catalog WHERE source_id = ? AND synced_at > ?)'
      const version = [source.id, source.syncedAt]
      const statements = [{
        sql: 'DELETE FROM radar_catalog_chunks WHERE source_id = ? AND ' + noNewerSnapshot,
        args: [source.id, ...version],
      }]
      for (let offset = 0; offset < compressed.length; offset += chunkSize) {
        statements.push({
          sql: 'INSERT INTO radar_catalog_chunks SELECT ?, ?, ? WHERE ' + noNewerSnapshot,
          args: [source.id, offset / chunkSize, compressed.subarray(offset, offset + chunkSize), ...version],
        })
      }
      statements.push({
        sql: 'INSERT INTO radar_catalog VALUES (?, ?) ON CONFLICT(source_id) DO UPDATE SET synced_at = excluded.synced_at WHERE radar_catalog.synced_at <= excluded.synced_at',
        args: version,
      })
      await db.batch(statements)
    }
  }

  async function syncTimes() {
    await ready()
    return Object.fromEntries((await db.all('SELECT source_id, synced_at FROM radar_catalog'))
      .map(row => [row.source_id, row.synced_at]))
  }

  return { ready, read, write, syncTimes, close: db.close }
}
