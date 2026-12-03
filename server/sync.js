import { createStore } from './store.js'

const store = createStore()
try {
  if (process.argv.includes('--reprocess')) {
    const snapshot = await store.reprocess()
    const count = store.opportunities(snapshot, store.listSources().map(source => source.id)).items.length
    console.log(count + ' oportunidades no catálogo reprocessado em ' + store.file)
  } else {
    const { snapshot, failures, updated } = await store.sync()
    if (updated) {
      const count = store.opportunities(snapshot, store.listSources().map(source => source.id)).items.length
      console.log(count + ' oportunidades no catálogo em ' + store.file)
    }
    for (const failure of failures) console.error('Falha em ' + failure.name + ': ' + failure.message)
    if (failures.length || !updated) process.exitCode = 1
  }
} catch (error) {
  console.error('Falha na atualização:', error)
  process.exitCode = 1
} finally {
  store.close?.()
}
