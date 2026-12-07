import { mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { catalogDatabase } from './database.js'
import { sqliteCatalog } from './sqlite-catalog.js'
import { uniqueConnections } from './petrobras-catalog.js'
import { restoreLegacySnapshot, sources, sourceInfo } from './sources/index.js'
import { identityForExport, originKey, updateIdentity, validateIdentity } from './opportunity-identity.js'
import { translateSource } from './opportunity-translation.js'
import { projectOpportunities } from './opportunity-catalog.js'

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
  const translated = Object.values(snapshot.sources).map(translateSource)
  const identity = snapshot.opportunityIdentity && validateIdentity(snapshot.opportunityIdentity)
  const missing = translated.filter(source => source.items.some(item => !identity?.entries[originKey(source.id, item.id)]))
  return {
    version: 2, sources: Object.fromEntries(translated.map(source => [source.id, source])),
    opportunityIdentity: identity && !missing.length ? identity : updateIdentity(identity, missing),
  }
}

export function createStore({
  directory = process.env.DATA_DIR || 'data',
  collectors = sources,
  fetchList = fetch,
  now = () => new Date(),
  storage = catalogDatabase(directory),
} = {}) {
  const sqlite = storage && sqliteCatalog(storage)
  const folder = resolve(directory)
  const file = join(folder, 'opportunities.json')
  const lockFile = join(folder, 'opportunities.lock')
  const byId = new Map(collectors.map(source => [source.id, source]))
  const combinedPetrobras = byId.has('petrobras') && byId.has('conexoes')
  const publicSourceId = id => combinedPetrobras && id === 'conexoes' ? 'petrobras' : id
  const publicSources = collectors.filter(source => publicSourceId(source.id) === source.id)
    .map(source => source.id === 'petrobras' ? { ...sourceInfo(source), name: 'Petrobras' } : sourceInfo(source))
  const activeSyncs = new Map()
  const activeCollections = new Map()
  const detailCache = new Map()

  function collectorIds(ids) {
    return [...new Set(ids.flatMap(id => combinedPetrobras && publicSourceId(id) === 'petrobras'
      ? ['petrobras', 'conexoes'] : [id]))]
  }

  async function read(ids) {
    if (sqlite) {
      const snapshot = await sqlite.read(ids && collectorIds(ids))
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
    if (sqlite) return sqlite.write(successes)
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
      const accepted = []
      for (const source of successes) {
        const saved = snapshot.sources[source.id]
        if (!saved || saved.syncedAt <= source.syncedAt) {
          snapshot.sources[source.id] = source
          accepted.push(source)
        }
      }
      snapshot.opportunityIdentity = updateIdentity(previous?.opportunityIdentity, accepted)
      await save(snapshot)
      return snapshot
    } finally {
      await lock.close().finally(() => rm(lockFile, { force: true }))
    }
  }

  function collect(source) {
    if (!activeCollections.has(source.id)) {
      const pending = Promise.resolve().then(async () => {
        const { items, records, diagnostics } = await source.collect({ fetch: fetchList })
        validateItems(items)
        const capture = { ...sourceInfo(source), syncedAt: now().toISOString(), captureId: randomUUID(), items, records,
          ...(diagnostics && { diagnostics }) }
        if (sqlite) await sqlite.stage(capture)
        else {
          await mkdir(folder, { recursive: true })
          const candidate = join(folder, '.capture-' + source.id + '-' + randomUUID() + '.tmp')
          try {
            await writeFile(candidate, JSON.stringify(capture), { flag: 'wx' })
            await rename(candidate, join(folder, '.capture-' + source.id + '.json'))
          } finally {
            await rm(candidate, { force: true })
          }
        }
        return translateSource(capture)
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
    await Promise.all(Array.from({ length: Math.min(2, selected.length) }, worker))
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
    const updatedSourceIds = [...new Set(successes.map(source => publicSourceId(source.id)))]
    return { snapshot, failures, updated: updatedSourceIds.length, updatedSourceIds }
  }

  function sync(id) {
    const ids = id === undefined ? null : collectorIds(Array.isArray(id) ? id : [id]).sort()
    const selected = ids ? ids.map(sourceId => byId.get(sourceId)) : collectors
    if (selected.some(source => !source)) throw new Error('Fonte desconhecida.')
    const key = ids && JSON.stringify(ids)
    if (!activeSyncs.has(key)) {
      activeSyncs.set(key, download(selected).finally(() => activeSyncs.delete(key)))
    }
    return activeSyncs.get(key)
  }

  function sourceCatalog(snapshot, id) {
    id = publicSourceId(id)
    const source = publicSources.find(source => source.id === id)
    if (!source) return null
    const saved = snapshot?.sources[id]
    const ids = collectorIds([id])
    if (ids.length === 1) {
      return { ...source, items: saved?.items ?? [], syncedAt: saved?.syncedAt ?? null,
        ...(byId.get(id).coverage && { coverage: byId.get(id).coverage }),
        ...(saved?.diagnostics && { diagnostics: saved.diagnostics }),
        ...(byId.get(id).loadDetails && { canLoadDetails: true }) }
    }
    const portals = ids.map(portalId => {
      const collector = byId.get(portalId)
      return { id: portalId, url: collector.url, name: portalId === 'petrobras' ? 'SIGITEC' : 'Conexões para Inovação',
        syncedAt: snapshot?.sources[portalId]?.syncedAt ?? null }
    })
    const sigitec = saved?.items ?? []
    const connections = uniqueConnections(sigitec, snapshot?.sources.conexoes?.items ?? [])
    const items = portals.flatMap(portal =>
      (portal.id === id ? sigitec : connections).map(item => ({
        ...item, id: portal.id === id ? item.id : portal.id + '/' + item.id,
        portalId: portal.id, portalName: portal.name,
      })))
    return { ...source, items, syncedAt: portals.map(portal => portal.syncedAt).filter(Boolean).sort().at(-1) ?? null,
      portals,
      ...(ids.some(portalId => byId.get(portalId).loadDetails) && { canLoadDetails: true }),
    }
  }

  async function loadDetails(snapshot, id, itemId) {
    const requestedId = id
    id = publicSourceId(id)
    if (combinedPetrobras && id === 'petrobras') {
      const prefix = 'conexoes/'
      if (itemId?.startsWith(prefix)) {
        id = 'conexoes'
        itemId = itemId.slice(prefix.length)
      } else if (requestedId === 'conexoes') {
        id = requestedId
      }
    }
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
    const catalogs = publicSources.map(source => sourceCatalog(snapshot, source.id))
    return {
      sources: catalogs.map(({ items, ...source }) => source),
      syncedAt: catalogs.map(source => source.syncedAt).filter(Boolean).sort().at(-1) ?? null,
      items: catalogs.flatMap(source => source.items.map(item => ({ ...item, sourceId: source.id }))),
    }
  }

  function opportunities(snapshot, ids) {
    const metadata = ids.map(id => sourceCatalog(snapshot, id)).filter(Boolean)
      .map(({ items, ...source }) => source)
    const selected = new Set(collectorIds(ids))
    const scoped = snapshot && { ...snapshot,
      sources: Object.fromEntries(Object.entries(snapshot.sources).filter(([id]) => selected.has(id))),
    }
    return {
      sources: metadata,
      syncedAt: metadata.map(source => source.syncedAt).filter(Boolean).sort().at(-1) ?? null,
      items: projectOpportunities(scoped, metadata, publicSourceId, id => Boolean(byId.get(id)?.loadDetails)),
    }
  }

  function exportSnapshot(snapshot, ids) {
    const selected = new Set(collectorIds(ids))
    const sources = Object.fromEntries(Object.entries(snapshot.sources).filter(([id]) => selected.has(id))
      .map(([id, { translation, translationVersion, captureId, ...source }]) => [id, source]))
    return { version: 2, sources, opportunityIdentity: identityForExport(snapshot.opportunityIdentity, selected) }
  }

  async function syncTimes() {
    if (sqlite) return sqlite.syncTimes()
    const snapshot = await read()
    return Object.fromEntries(Object.values(snapshot?.sources ?? {}).map(source => [source.id, source.syncedAt]))
  }

  async function reprocess() {
    const snapshot = await read()
    if (!snapshot) throw new Error('O catálogo ainda está sem cópia.')
    const sources = Object.values(snapshot.sources).map(({ translationVersion, ...source }) => translateSource(source))
    return await merge(sources) ?? await read()
  }

  return { read, readIdentity: sqlite?.readIdentity ?? (async () => (await read())?.opportunityIdentity),
    sync, syncTimes, reprocess, collectorIds, catalog, opportunities, exportSnapshot, sourceCatalog, loadDetails, listSources: () => publicSources, publicSourceId,
    file: sqlite ? fileURLToPath(storage.url) : file,
    importSnapshot: sqlite && (snapshot => {
      const imported = readSnapshot(snapshot)
      return sqlite.write(Object.values(imported.sources), imported.opportunityIdentity)
    }),
    ready: sqlite?.ready,
    close: sqlite?.close,
  }
}
