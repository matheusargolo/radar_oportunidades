import { createStore } from './store.js'

const store = createStore()
try {
  const data = await store.sync()
  console.log(`${data.items.length} oportunidades salvas em ${store.file}`)
} catch (error) {
  console.error('Falha na atualização:', error)
  process.exitCode = 1
}
