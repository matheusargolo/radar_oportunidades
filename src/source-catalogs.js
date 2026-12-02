import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import { readCatalog, removeCatalog, saveCatalog } from './catalog-storage.js'

const catalogKey = (userId, id) => id === 'petrobras' ? [String(userId), id, 'portals'] : [String(userId), id]

export function useSourceCatalogs(userId) {
  const [entries, setEntries] = useState(() => new Map())
  const pending = useRef(new Map())
  const active = useRef(true)

  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])

  const update = useCallback((id, changes) => {
    setEntries(current => new Map(current).set(id, { ...current.get(id), ...changes }))
  }, [])

  const request = useCallback(async (id, { explore, sync = false, readSaved, collectIfMissing }) => {
    if (pending.current.has(id)) return
    const operation = { invalidated: false }
    pending.current.set(id, operation)
    update(id, { stale: false, loading: !sync, syncing: sync, error: '' })
    const key = catalogKey(userId, id)
    const path = `sources/${id}`
    const query = explore ? '?explore=1' : ''
    const collect = () => api(path + '/sync' + query, 'POST')
    try {
      if (readSaved) {
        const saved = await readCatalog(key)
        if (saved?.syncedAt && !operation.invalidated) {
          update(id, { catalog: saved })
          return
        }
        if (!active.current) return
      }
      let catalog = sync ? await collect() : await api(path + query)
      if (active.current && collectIfMissing && !operation.invalidated && !catalog.syncedAt) catalog = await collect()
      const failed = catalog.failedSources?.map(source => source.name)
      const error = failed?.length ? 'Falha ao atualizar: ' + failed.join(', ') + '.' : ''
      update(id, { catalog, error })
      if (active.current && !operation.invalidated && catalog.syncedAt) saveCatalog(key, catalog)
    } catch (error) {
      update(id, { error: error.message })
    } finally {
      pending.current.delete(id)
      update(id, { loading: false, syncing: false })
    }
  }, [update, userId])

  function invalidate(ids) {
    for (const id of ids) {
      const operation = pending.current.get(id)
      if (operation) operation.invalidated = true
      removeCatalog(catalogKey(userId, id))
    }
    setEntries(current => {
      const next = new Map(current)
      for (const id of ids) {
        if (next.has(id)) next.set(id, { ...next.get(id), stale: true })
      }
      return next
    })
  }

  return { entries, request, invalidate }
}
