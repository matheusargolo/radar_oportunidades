import { createStore } from './store.js'

const store = createStore()
try {
  const { snapshot, failures, updated } = await store.sync()
  if (updated) console.log(`${store.catalog(snapshot).items.length} oportunidades no catálogo em ${store.file}`)
  for (const failure of failures) console.error(`Falha em ${failure.name}: ${failure.message}`)
  if (failures.length || !updated) process.exitCode = 1
} catch (error) {
  console.error('Falha na atualização:', error)
  process.exitCode = 1
} finally {
  store.close?.()
}
