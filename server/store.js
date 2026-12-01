import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { LIST_URL, PORTAL_URL, normalizeOpportunities } from './opportunities.js'

export function createStore({ directory = process.env.DATA_DIR || 'data', fetchList = fetch, now = () => new Date() } = {}) {
  const folder = resolve(directory)
  const file = join(folder, 'opportunities.json')
  let activeSync

  async function read() {
    try {
      const data = JSON.parse(await readFile(file, 'utf8'))
      if (data.version !== 1 || !Array.isArray(data.items) || !data.syncedAt) throw new Error('Formato inválido.')
      return data
    } catch (error) {
      if (error.code === 'ENOENT') return null
      throw new Error('Não foi possível ler o backup local.', { cause: error })
    }
  }

  async function download() {
    const response = await fetchList(LIST_URL, {
      headers: { Accept: 'application/json', Referer: PORTAL_URL },
      signal: AbortSignal.timeout(90_000),
    })
    if (!response.ok) throw new Error(`O portal respondeu com HTTP ${response.status}.`)
    const records = await response.json()
    const items = normalizeOpportunities(records)
    if (!items.length) throw new Error('O portal devolveu uma lista vazia. O backup anterior foi preservado, se existente.')
    const snapshot = { version: 1, source: PORTAL_URL, syncedAt: now().toISOString(), items, records }
    await mkdir(folder, { recursive: true })
    const temporary = join(folder, `opportunities-${randomUUID()}.tmp`)
    try {
      await writeFile(temporary, JSON.stringify(snapshot, null, 2) + '\n', { flag: 'wx' })
      await rename(temporary, file)
    } finally {
      await rm(temporary, { force: true })
    }
    return snapshot
  }

  function sync() {
    activeSync ??= download().finally(() => { activeSync = undefined })
    return activeSync
  }

  return { read, sync, file }
}
