let database

function openDatabase() {
  if (!globalThis.indexedDB) return Promise.resolve(null)
  database ??= new Promise(resolve => {
    const request = indexedDB.open('radar-catalogs', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('catalogs')
    request.onsuccess = () => resolve(request.result)
    request.onerror = request.onblocked = () => resolve(null)
  }).catch(() => null)
  return database
}

async function access(mode, action) {
  const db = await openDatabase()
  if (!db) return
  return new Promise(resolve => {
    const transaction = db.transaction('catalogs', mode)
    const request = action(transaction.objectStore('catalogs'))
    transaction.oncomplete = () => resolve(request.result)
    transaction.onabort = transaction.onerror = () => resolve(undefined)
  }).catch(() => undefined)
}

export const readCatalog = key => access('readonly', store => store.get(key))
export const saveCatalog = (key, catalog) => access('readwrite', store => store.put(catalog, key))
export const removeCatalog = key => access('readwrite', store => store.delete(key))
export const clearSavedCatalogs = () => access('readwrite', store => store.clear())
