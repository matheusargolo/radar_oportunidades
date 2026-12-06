import { createHash } from 'node:crypto'

export const originKey = (collectorId, externalId) => JSON.stringify([collectorId, externalId])
export const legacyKey = (collectorId, externalId) => collectorId === 'conexoes'
  ? originKey('petrobras', 'conexoes/' + externalId) : originKey(collectorId, externalId)

export const aggregators = new Set(['atlas', 'fomenta', 'capitaai', 'firjan'])

export function identitySignals(collectorId, item, facts) {
  const url = new URL(item.url)
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key)
  }
  url.searchParams.sort()
  const specific = !/\/(?:index|login|editais|chamadas|oportunidades)\/?$/i.test(url.pathname) && (
    url.pathname.split('/').filter(Boolean).length > 1 || /\/\d+\/?$/.test(url.pathname) ||
    /\/[^/]*\d[^/]*$/.test(url.pathname) || url.searchParams.has('id')
  )
  const signals = []
  // A Fundação reutiliza o endereço do programa nas diferentes edições.
  if (specific && collectorId !== 'isoc' && (!aggregators.has(collectorId) || !/(fomentabr\.org|trasatti\.github\.io|capitaai\.|firjan\.com\.br)/i.test(url.hostname))) {
    signals.push('url:' + url.hostname.replace(/^www\./, '') + url.pathname.replace(/\/$/, '') + url.search + url.hash)
  }
  if (facts.officialIdentifier) signals.push('official:' + facts.officialIdentifier)
  return signals
}

export function resolveIdentity(identity, id) {
  while (identity && Object.hasOwn(identity.redirects, id)) id = identity.redirects[id]
  return id
}

export function validateIdentity(identity) {
  if (!identity || identity.version !== 1 || !identity.entries || !identity.redirects ||
    Array.isArray(identity.entries) || Array.isArray(identity.redirects)) throw new Error('Identidade de catálogo inválida.')
  const validId = id => typeof id === 'string' && /^opp-[0-9a-f]{32}$/.test(id)
  for (const [key, entry] of Object.entries(identity.entries)) {
    const origin = JSON.parse(key)
    if (!Array.isArray(origin) || origin.length !== 2 || origin.some(value => typeof value !== 'string' || !value) ||
      !validId(entry?.id) || !Array.isArray(entry.signals) || entry.signals.some(signal => typeof signal !== 'string') ||
      !Number.isFinite(Date.parse(entry.firstSeen))) throw new Error('Vínculo de oportunidade inválido.')
  }
  const done = new Set()
  for (const id of Object.keys(identity.redirects)) {
    const chain = new Set()
    let current = id
    while (Object.hasOwn(identity.redirects, current) && !done.has(current)) {
      const next = identity.redirects[current]
      if (!validId(current) || !validId(next) || chain.has(current)) throw new Error('Redirecionamento de oportunidade inválido.')
      chain.add(current)
      current = next
    }
    for (const member of chain) done.add(member)
  }
  return identity
}

export function updateIdentity(previous, sources) {
  const identity = { version: 1, entries: { ...previous?.entries }, redirects: { ...previous?.redirects } }
  const bySignal = new Map()
  const rank = new Map()
  function index(entry) {
    const id = resolveIdentity(identity, entry.id)
    const oldest = rank.get(id)
    if (!oldest || entry.firstSeen < oldest) rank.set(id, entry.firstSeen)
    for (const signal of entry.signals) {
      if (!bySignal.has(signal)) bySignal.set(signal, new Set())
      bySignal.get(signal).add(id)
    }
  }
  function sigitecRecord(collector, externalId) {
    const match = collector === 'petrobras' && /^opportunity(?:sigitec)?\/(\d+)$/.exec(externalId)
    return match ? 'sigitec:' + match[1] : null
  }
  for (const [key, entry] of Object.entries(identity.entries)) {
    const sigitec = sigitecRecord(...JSON.parse(key))
    index(sigitec ? { ...entry, signals: [...entry.signals, sigitec] } : entry)
  }
  for (const source of sources) {
    for (const item of source.items) {
      const key = originKey(source.id, item.id)
      const prior = identity.entries[key]
      const sigitec = sigitecRecord(source.id, item.id)
      const signals = [...identitySignals(source.id, item, source.translation[item.id]), ...(sigitec ? [sigitec] : [])]
      const matches = [...new Set(signals.flatMap(signal => [...(bySignal.get(signal) ?? [])])
        .map(id => resolveIdentity(identity, id)))]
      const existing = prior && resolveIdentity(identity, prior.id)
      let id = existing || 'opp-' + createHash('sha256').update(key).digest('hex').slice(0, 32)
      if (matches.length === 1) {
        const [match] = matches
        if (!existing) id = match
        else if (existing !== match) {
          const ids = [existing, match].sort((a, b) => rank.get(a).localeCompare(rank.get(b)) || a.localeCompare(b))
          identity.redirects[ids[1]] = ids[0]
          id = ids[0]
        }
      }
      const entry = { id, signals, firstSeen: prior?.firstSeen ?? source.syncedAt }
      identity.entries[key] = entry
      index(entry)
    }
  }
  return identity
}

export function identityForExport(identity, collectors) {
  if (!identity) return undefined
  const entries = Object.fromEntries(Object.entries(identity.entries).filter(([key]) => collectors.has(JSON.parse(key)[0])))
  const redirects = {}
  for (const { id } of Object.values(entries)) {
    const resolved = resolveIdentity(identity, id)
    if (resolved !== id) redirects[id] = resolved
  }
  return { version: 1, entries, redirects }
}
