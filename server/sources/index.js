import { petrobras } from './petrobras.js'
import erasmus from './erasmus.js'

export const sources = [petrobras, erasmus]

export function sourceInfo({ id, name, url }) {
  return { id, name, url }
}

export function restoreLegacySnapshot(data) {
  const collector = sources.find(source => source.url === data.source && source.restoreLegacy)
  if (!collector) throw new Error('Fonte do backup anterior desconhecida.')
  const source = { ...sourceInfo(collector), ...collector.restoreLegacy(data) }
  return { version: 2, sources: { [source.id]: source } }
}
