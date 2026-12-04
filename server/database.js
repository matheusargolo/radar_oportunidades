import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath, pathToFileURL } from 'node:url'

const queues = new Map()

export function catalogDatabase(directory) {
  return process.env.RADAR_STORAGE === 'sqlite'
    ? { url: pathToFileURL(join(directory, 'radar.sqlite')).href } : null
}

export function database({ url }) {
  const file = fileURLToPath(url)
  mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL')
  const direct = {
    all: (sql, ...args) => db.prepare(sql).all(...args),
    get: (sql, ...args) => db.prepare(sql).get(...args),
    run: (sql, ...args) => db.prepare(sql).run(...args),
    batch: statements => {
      for (const statement of statements) {
        if (typeof statement === 'string') db.exec(statement)
        else db.prepare(statement.sql).run(...statement.args)
      }
    },
  }
  const queue = queues.get(file) ?? { pending: Promise.resolve(), connections: 0 }
  queues.set(file, queue)
  queue.connections++
  function enqueue(work) {
    const result = queue.pending.then(work)
    queue.pending = result.catch(() => {})
    return result
  }
  const transaction = (work, mode = 'write') => enqueue(async () => {
    db.exec(mode === 'read' ? 'BEGIN' : 'BEGIN IMMEDIATE')
    try {
      const result = await work(direct)
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  })
  return {
    all: (...args) => enqueue(() => direct.all(...args)),
    get: (...args) => enqueue(() => direct.get(...args)),
    run: (...args) => enqueue(() => direct.run(...args)),
    batch: statements => transaction(tx => tx.batch(statements)),
    transaction,
    close() {
      db.close()
      if (--queue.connections === 0) queues.delete(file)
    },
  }
}
