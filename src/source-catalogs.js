import { useCallback, useRef, useState } from 'react'
import { api } from './api.js'

export function useSourceCatalogs() {
  const [entries, setEntries] = useState(() => new Map())
  const pending = useRef(new Set())

  const update = useCallback((id, changes) => {
    setEntries(current => new Map(current).set(id, { ...current.get(id), ...changes }))
  }, [])

  const request = useCallback(async (id, { explore, sync, collectIfMissing }) => {
    if (pending.current.has(id)) return
    pending.current.add(id)
    update(id, { stale: false, loading: !sync, syncing: sync, error: '' })
    const path = `sources/${id}`
    const query = explore ? '?explore=1' : ''
    const collect = () => api(path + '/sync' + query, 'POST')
    try {
      let catalog = sync ? await collect() : await api(path + query)
      if (collectIfMissing && !catalog.syncedAt) catalog = await collect()
      update(id, { catalog })
    } catch (error) {
      update(id, { error: error.message })
    } finally {
      pending.current.delete(id)
      update(id, { loading: false, syncing: false })
    }
  }, [update])

  function invalidate(ids) {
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
