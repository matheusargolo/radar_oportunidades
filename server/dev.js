import { createServer } from 'vite'
import { startServer } from './index.js'

const api = await startServer({ port: 3000 })
try {
  const web = await createServer()
  await web.listen()
  web.printUrls()
} catch (error) {
  api.close()
  throw error
}
