import { backup, DatabaseSync } from 'node:sqlite'
import { chmod, link, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createAuth } from './auth.js'
import { createStore } from './store.js'

const [source, catalog] = process.argv.slice(2)
if (!source) throw new Error('Informe o caminho do snapshot SQLite e, se houver, do catálogo JSON legado.')

const directory = process.env.DATA_DIR || 'data'
await mkdir(directory, { recursive: true })
const staging = await mkdtemp(join(directory, '.restore-'))
const file = join(staging, 'radar.sqlite')
const storage = { url: pathToFileURL(file).href }

try {
  const origin = new DatabaseSync(source, { readOnly: true })
  try {
    const accounts = origin.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='users'").get()
    if (!accounts) throw new Error('O snapshot não contém a tabela de contas do Radar.')
    await backup(origin, file)
  } finally {
    origin.close()
  }

  const auth = await createAuth(staging, storage)
  auth.close()
  const store = createStore({ directory: staging, storage })
  try {
    await store.ready()
    if (catalog) await store.importSnapshot(JSON.parse(await readFile(catalog, 'utf8')))
    const snapshot = await store.read()
    console.log(JSON.stringify(Object.values(snapshot?.sources ?? {}).map(({ id, syncedAt, items }) =>
      ({ id, syncedAt, items: items.length }))))
  } finally {
    store.close()
  }

  const verified = new DatabaseSync(file)
  try {
    if (verified.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' ||
        verified.prepare('PRAGMA foreign_key_check').get()) throw new Error('O snapshot não passou na verificação de integridade.')
  } finally {
    verified.close()
  }
  await chmod(file, 0o600)
  await link(file, join(directory, 'radar.sqlite'))
  console.log('Snapshot validado e instalado.')
} finally {
  await rm(staging, { recursive: true, force: true })
}
