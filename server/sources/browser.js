import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'

const candidates = [
  process.env.RADAR_CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]

let pendingBrowser = Promise.resolve()

export function publicBrowser(url, read, options) {
  if (process.env.RENDER !== 'true') return browse(url, read, options)
  const result = pendingBrowser.then(() => browse(url, read, options))
  pendingBrowser = result.catch(() => {})
  return result
}

async function browse(url, read, { timeout = 22_000 } = {}) {
  const executablePath = candidates.find(candidate => candidate && existsSync(candidate))
  if (!executablePath) throw new Error('Chromium não encontrado. Defina RADAR_CHROME.')
  const browser = await chromium.launch({ executablePath, headless: true, timeout: 20_000 })
  try {
    const page = await browser.newPage({ locale: 'pt-BR' })
    page.setDefaultTimeout(16_000)
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout })
    return await read(page)
  } finally {
    await browser.close()
  }
}
