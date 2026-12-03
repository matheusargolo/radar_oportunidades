import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { createAuth } from './auth.js'
import { cloudDatabase, database } from './database.js'
import { createStore } from './store.js'
import { analysisTables } from './analysis.js'

const remote = cloudDatabase()
if (!remote) throw new Error('Configure o acesso ao Turso antes de importar.')

const [directory = process.env.DATA_DIR || 'data', mode] = process.argv.slice(2)
if (mode && mode !== '--catalog-only') throw new Error('Use somente a opção --catalog-only.')

const alertTables = {
  radar_alerts: ['id', 'user_id', 'query', 'source_id', 'open_only', 'created_at', 'last_run'],
  radar_alert_coverage: ['alert_id', 'source_id'],
  radar_alert_seen: ['alert_id', 'opportunity_key'],
  radar_alert_mail: ['alert_id', 'day', 'source_ids', 'opportunity_keys', 'body', 'state', 'retry_at'],
  radar_alert_batches: ['id', 'user_id', 'day', 'opportunity_keys', 'state'],
}

async function importAccountData(local, tx) {
  const tables = new Set(local.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name))
  for (const [table, baseColumns] of Object.entries({ ...alertTables, ...analysisTables })) {
    if (!tables.has(table)) continue
    const optional = table === 'radar_alert_mail'
      ? local.prepare('PRAGMA table_info(radar_alert_mail)').all().map(column => column.name).filter(name => ['html', 'batch_id'].includes(name)) : []
    const columns = [...baseColumns, ...optional]
    const fields = columns.join(', ')
    const sql = `INSERT INTO ${table} (${fields}) VALUES (${columns.map(() => '?').join(', ')})`
    let batch = []
    for (const row of local.prepare(`SELECT ${fields} FROM ${table}`).iterate()) {
      batch.push({ sql, args: columns.map(column => row[column]) })
      if (batch.length === 100) {
        await tx.batch(batch)
        batch = []
      }
    }
    if (batch.length) await tx.batch(batch)
  }
}

const origin = createStore({ directory, remote: null })
const destination = createStore({ remote })
try {
  const snapshot = await origin.read()
  if (!snapshot) throw new Error('O catálogo local está ausente.')
  if (mode !== '--catalog-only') {
    const local = new DatabaseSync(join(directory, 'accounts.sqlite'), { readOnly: true })
    try {
      const columns = local.prepare('PRAGMA table_info(users)').all().map(column => column.name)
      const approved = columns.includes('approved') ? 'approved' : '1 AS approved'
      const users = local.prepare('SELECT id, login, name, role, password_hash, source_ids, disabled, ' + approved + ' FROM users').all()
      const auth = await createAuth(directory, remote)
      auth.close()
      const cloud = database(remote)
      try {
        await cloud.transaction(async tx => {
          if (await tx.get('SELECT 1 FROM users LIMIT 1')) {
            throw new Error('O Turso já tem contas. Use --catalog-only para importar apenas oportunidades.')
          }
          if (users.length) await tx.batch(users.map(user => ({
            sql: 'INSERT INTO users (id, login, name, role, password_hash, source_ids, disabled, approved) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            args: Object.values(user),
          })))
          await importAccountData(local, tx)
        })
        console.log(users.length + ' contas importadas.')
      } finally {
        cloud.close()
      }
    } finally {
      local.close()
    }
  }
  await destination.importSnapshot(snapshot)
  console.log(Object.keys(snapshot.sources).length + ' fontes importadas.')
} finally {
  destination.close()
}
