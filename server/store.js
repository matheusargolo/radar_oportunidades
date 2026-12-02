import { mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { cloudDatabase } from './database.js'
import { cloudCatalog } from './cloud-catalog.js'
import { restoreLegacySnapshot, sources, sourceInfo } from './sources/index.js'

function validateItems(items) {
  if (!Array.isArray(items)) throw new Error('Lista de oportunidades inválida.')
  const ids = new Set()
  for (const item of items) {
    const textFields = ['id', 'title', 'code', 'objective', 'statusLabel', 'deadline', 'url']
    if (!item || textFields.some(field => typeof item[field] !== 'string') ||
        !item.id.trim() || !item.title.trim() || typeof item.submissionsOpen !== 'boolean' ||
        !URL.canParse(item.url) || !['https:', 'http:'].includes(new URL(item.url).protocol) ||
        ids.has(item.id)) {
      throw new Error('Oportunidade inválida ou com identificador duplicado.')
    }
    ids.add(item.id)
  }
}

function readSnapshot(data) {
  const snapshot = data.version === 1 ? restoreLegacySnapshot(data) : data
  if (snapshot.version !== 2 || !snapshot.sources || typeof snapshot.sources !== 'object' || Array.isArray(snapshot.sources)) {
    throw new Error('Formato inválido.')
  }
  for (const [id, source] of Object.entries(snapshot.sources)) {
    if (source.id !== id || typeof source.name !== 'string' || !URL.canParse(source.url) ||
        !['https:', 'http:'].includes(new URL(source.url).protocol) || !Number.isFinite(Date.parse(source.syncedAt))) {
      throw new Error('Fonte inválida.')
    }
    validateItems(source.items)
  }
  return snapshot
}

export function createStore({
  directory = process.env.DATA_DIR || 'data',
  collectors = sources,
  fetchList = fetch,
  now = () => new Date(),
  remote = cloudDatabase(),
} = {}) {
  const cloud = remote && cloudCatalog(remote)
  const folder = resolve(directory)
  const file = join(folder, 'opportunities.json')
  const lockFile = join(folder, 'opportunities.lock')
  const byId = new Map(collectors.map(source => [source.id, source]))
  const activeSyncs = new Map()
  const activeCollections = new Map()
  const detailCache = new Map()

  async function read(ids) {
    if (cloud) {
      const snapshot = await cloud.read(ids)
      return snapshot && readSnapshot(snapshot)
    }
    try {
      return readSnapshot(JSON.parse(await readFile(file, 'utf8')))
    } catch (error) {
      if (error.code === 'ENOENT') return null
      throw new Error('Não foi possível ler o backup local.', { cause: error })
    }
  }

  async function save(snapshot) {
    const temporary = join(folder, `opportunities-${randomUUID()}.tmp`)
    try {
      await writeFile(temporary, JSON.stringify(snapshot, null, 2) + '\n', { flag: 'wx' })
      await rename(temporary, file)
    } finally {
      await rm(temporary, { force: true })
    }
  }

  async function merge(successes) {
    if (cloud) return cloud.write(successes)
    await mkdir(folder, { recursive: true })
    const deadline = Date.now() + 5_000
    let lock
    while (!lock) {
      try {
        lock = await open(lockFile, 'wx')
      } catch (error) {
        if (error.code !== 'EEXIST') throw error
        if (Date.now() >= deadline) throw new Error('O catálogo está bloqueado para gravação.')
        await setTimeout(50)
      }
    }
    try {
      const previous = await read()
      const snapshot = { version: 2, sources: { ...previous?.sources } }
      for (const source of successes) {
        const saved = snapshot.sources[source.id]
        if (!saved || saved.syncedAt <= source.syncedAt) snapshot.sources[source.id] = source
      }
      await save(snapshot)
      return snapshot
    } finally {
      await lock.close().finally(() => rm(lockFile, { force: true }))
    }
  }

  function collect(source) {
    if (!activeCollections.has(source.id)) {
      const pending = Promise.resolve().then(async () => {
        const { items, records } = await source.collect({ fetch: fetchList })
        validateItems(items)
        return { ...sourceInfo(source), syncedAt: now().toISOString(), items, records }
      }).finally(() => activeCollections.delete(source.id))
      activeCollections.set(source.id, pending)
    }
    return activeCollections.get(source.id)
  }

  async function download(selected) {
    const results = []
    let next = 0
    async function worker() {
      while (next < selected.length) {
        const index = next++
        try {
          results[index] = { status: 'fulfilled', value: await collect(selected[index]) }
        } catch (reason) {
          results[index] = { status: 'rejected', reason }
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(process.env.RENDER === 'true' ? 2 : 6, selected.length) }, worker))
    const successes = []
    const failures = []
    for (const [index, result] of results.entries()) {
      if (result.status === 'fulfilled') {
        successes.push(result.value)
      } else {
        failures.push({ ...sourceInfo(selected[index]), message: result.reason?.message ?? String(result.reason) })
      }
    }
    const merged = successes.length ? await merge(successes) : null
    const snapshot = merged ?? await read(selected.map(source => source.id))
    return { snapshot, failures, updated: successes.length }
  }

  function sync(id) {
    const ids = Array.isArray(id) ? [...new Set(id)].sort() : id === undefined ? null : [id]
    const selected = ids ? ids.map(sourceId => byId.get(sourceId)) : collectors
    if (selected.some(source => !source)) throw new Error('Fonte desconhecida.')
    const key = ids && JSON.stringify(ids)
    if (!activeSyncs.has(key)) {
      activeSyncs.set(key, download(selected).finally(() => activeSyncs.delete(key)))
    }
    return activeSyncs.get(key)
  }

  function sourceCatalog(snapshot, id) {
    const source = byId.get(id)
    if (!source) return null
    const saved = Object.hasOwn(snapshot?.sources ?? {}, id) ? snapshot.sources[id] : null
    return { ...sourceInfo(source), items: saved?.items ?? [], syncedAt: saved?.syncedAt ?? null,
      ...(source.loadDetails && { canLoadDetails: true }),
    }
  }

  async function loadDetails(snapshot, id, itemId) {
    const saved = snapshot?.sources[id]
    const item = saved?.items.find(value => value.id === itemId)
    if (!item) return undefined
    const source = byId.get(id)
    if (!source.loadDetails) return null

    const key = JSON.stringify([id, saved.syncedAt, itemId, item.url])
    const now = Date.now()
    const cached = detailCache.get(key)
    if (cached?.until > now) return cached.value
    detailCache.delete(key)
    if (detailCache.size >= 128) detailCache.delete(detailCache.keys().next().value)

    const entry = { until: now + 15 * 60 * 1000 }
    entry.value = Promise.resolve().then(() => source.loadDetails({ item, fetch: fetchList })).catch(error => {
      if (detailCache.get(key) === entry) detailCache.delete(key)
      throw error
    })
    detailCache.set(key, entry)
    return entry.value
  }

  function catalog(snapshot) {
    const saved = Object.values(snapshot?.sources ?? {}).filter(source => byId.has(source.id))
    const savedById = new Map(saved.map(source => [source.id, source]))
    return {
      sources: collectors.map(source => {
        const info = savedById.get(source.id) ?? source
        return { ...sourceInfo(info), syncedAt: info.syncedAt ?? null, ...(source.loadDetails && { canLoadDetails: true }) }
      }),
      syncedAt: saved.map(source => source.syncedAt).sort().at(-1) ?? null,
      items: saved.flatMap(source => source.items.map(item => ({ ...item, sourceId: source.id }))),
    }
  }

  return { read, sync, catalog, sourceCatalog, loadDetails, listSources: () => collectors.map(sourceInfo),
    file: cloud ? 'Turso' : file,
    importSnapshot: cloud && (snapshot => cloud.write(Object.values(readSnapshot(snapshot).sources))),
    ready: cloud?.ready,
    close: cloud?.close,
  }
}
