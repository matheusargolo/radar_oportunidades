import { deadlineDay } from './opportunities.js'

const normalizedTitle = title => title.normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

export function uniqueConnections(sigitec, connections) {
  if (!sigitec.length || !connections.length) return connections
  const urls = new Set(sigitec.map(item => item.url))
  const official = sigitec.map(item => ({ day: deadlineDay(item.deadline), title: normalizedTitle(item.title) }))
  return connections.filter(item => {
    if (urls.has(item.url)) return false
    const day = deadlineDay(item.deadline)
    if (!day) return true
    const title = normalizedTitle(item.title)
    // Conexões publishes some titles with an ellipsis, sometimes in the middle of the final word.
    const truncated = title.length >= 40 && /(?:…|\.{3})\s*$/.test(item.title)
    const candidates = official.filter(record => record.day === day &&
      (record.title === title || (truncated && record.title.startsWith(title))))
    return candidates.length !== 1
  })
}
