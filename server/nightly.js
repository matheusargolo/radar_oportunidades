import { createAuth } from './auth.js'
import { nightAt, runNightly } from './alerts.js'
import { createMailer } from './mail.js'
import { createStore } from './store.js'

const night = nightAt(new Date())
const checking = process.argv.includes('--check')
if (night.active || checking) {
  const auth = await createAuth()
  let store
  try {
    const send = createMailer()
    if (!checking) {
      store = createStore()
      await store.ready?.()
      await runNightly({ store, alerts: auth.alerts, send, night,
        baseUrl: process.env.RADAR_BASE_URL || 'http://localhost:3000' })
    }
    const health = await auth.alerts.health(night.day, Boolean(send))
    console.log(JSON.stringify(health))
    if (checking && (health.lastCompletedNight !== night.day ||
      health.collection !== 'complete' || !['accepted', 'idle'].includes(health.email))) {
      process.exitCode = 1
    }
  } finally {
    store?.close?.()
    auth.close()
  }
}
