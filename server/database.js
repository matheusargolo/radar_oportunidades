import { createClient } from '@libsql/client'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

function localDatabase(url) {
  const db = new DatabaseSync(fileURLToPath(url))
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
  let pending = Promise.resolve()
  function enqueue(work) {
    const result = pending.then(work)
    pending = result.catch(() => {})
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
    close: () => db.close(),
  }
}

export function database(options) {
  if (options.url.startsWith('file:')) return localDatabase(options.url)
  const client = createClient(options)
  function queries(handle) {
    const execute = (sql, args) => handle.execute({ sql, args })
    return {
      all: async (sql, ...args) => (await execute(sql, args)).rows,
      get: async (sql, ...args) => (await execute(sql, args)).rows[0],
      run: async (sql, ...args) => ({ changes: (await execute(sql, args)).rowsAffected }),
      batch: statements => handle.batch(statements),
    }
  }
  return {
    ...queries(client),
    async transaction(work, mode = 'write') {
      const tx = await client.transaction(mode)
      try {
        const result = await work(queries(tx))
        await tx.commit()
        return result
      } finally {
        tx.close()
      }
    },
    close: () => client.close(),
  }
}

export function cloudDatabase(env = process.env) {
  const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken, RENDER } = env
  if (!url && !authToken && RENDER !== 'true') return null
  if (!url || !authToken || !/^(?:libsql|https):\/\//.test(url)) {
    throw new Error('Configure TURSO_DATABASE_URL e TURSO_AUTH_TOKEN para usar o armazenamento persistente.')
  }
  return { url, authToken }
}
