import { aggregators, legacyKey, originKey, resolveIdentity } from './opportunity-identity.js'

function reconcileSchedule(preferred, schedules) {
  const signature = step => JSON.stringify([step.type, step.requires ?? null])
  const equivalent = (left, right) => left === right ||
    (left.includes('T') && right.includes('T') && Date.parse(left) === Date.parse(right))
  let conflict = false
  const timeline = preferred.map(step => ({ ...step }))
  const submission = timeline.filter(step => step.type === 'submission')
  for (const facts of schedules) {
    const comparison = facts.timeline.filter(step => step.type === 'submission')
    if (comparison.length !== submission.length) {
      conflict = true
      continue
    }
    for (const [index, current] of submission.entries()) {
      const other = comparison[index]
      if (signature(current) !== signature(other)) {
        conflict = true
        continue
      }
      for (const key of ['start', 'end']) {
        if (current[key] && other[key] && !equivalent(current[key], other[key])) conflict = true
        else current[key] ??= other[key]
      }
    }
  }
  return { timeline, conflict }
}

export function projectOpportunities(snapshot, metadata, publicSourceId, canLoadDetails) {
  const groups = new Map()
  const sources = new Map(metadata.map(source => [source.id, source]))
  for (const saved of Object.values(snapshot?.sources ?? {})) {
    const sourceId = publicSourceId(saved.id)
    if (!sources.has(sourceId)) continue
    for (const item of saved.items) {
      const entry = snapshot.opportunityIdentity.entries[originKey(saved.id, item.id)]
      if (!entry) continue
      const id = resolveIdentity(snapshot.opportunityIdentity, entry.id)
      const portal = sources.get(sourceId).portals?.find(portal => portal.id === saved.id)
      const origin = {
        collectorId: saved.id, externalId: item.id, sourceId,
        sourceName: sources.get(sourceId).name, portalName: portal?.name,
        legacyId: saved.id === sourceId ? item.id : saved.id + '/' + item.id,
        canLoadDetails: canLoadDetails(saved.id),
        capturedAt: saved.syncedAt,
      }
      if (!groups.has(id)) groups.set(id, [])
      groups.get(id).push({ origin, item, facts: saved.translation[item.id] })
    }
  }
  return [...groups].map(([id, rows]) => {
    rows.sort((a, b) => Number(aggregators.has(a.origin.collectorId)) - Number(aggregators.has(b.origin.collectorId)) ||
      Number(a.origin.collectorId === 'conexoes') - Number(b.origin.collectorId === 'conexoes') ||
      a.origin.collectorId.localeCompare(b.origin.collectorId) || a.origin.externalId.localeCompare(b.origin.externalId))
    const primary = rows[0]
    const verified = rows.filter(row => row.facts.officialSchedule)
    const authoritative = verified.length ? verified : rows.filter(row => !aggregators.has(row.origin.collectorId))
    const candidates = (authoritative.length ? authoritative : rows).filter(row =>
      row.facts.timeline.some(step => step.type === 'submission') || row.facts.publishedStatus !== 'unknown')
    const schedules = candidates.filter(row => row.facts.timeline.some(step => step.type === 'submission'))
    const preferredSchedule = schedules[0] ?? candidates[0] ?? primary
    const { timeline, conflict } = reconcileSchedule(preferredSchedule.facts.timeline, schedules.map(row => row.facts))
    const blocking = candidates.find(row => ['cancelled', 'suspended'].includes(row.facts.publishedStatus))
    const publishedStatus = blocking?.facts.publishedStatus ?? preferredSchedule.facts.publishedStatus
    const detailOrigin = rows.find(row => row.origin.canLoadDetails)?.origin
    const links = [...new Map(rows.flatMap(row => row.facts.links.map(link => [link.url, link])).reverse()).values()]
    const description = rows.find(row => row.facts.description)?.facts.description ?? null
    const origins = rows.map(({ origin, facts }) => ({ ...origin, attributes: facts.attributes, reportedDeadline: facts.originalDeadline }))
    return {
      ...primary.item, ...primary.facts, id, description, objective: description ?? '', links, origins,
      sourceId: primary.origin.sourceId, portalName: primary.origin.portalName,
      sourceIds: [...new Set(origins.map(origin => origin.sourceId))],
      details: Object.assign({}, ...rows.map(row => row.facts.attributes).reverse()),
      detailOrigin,
      participation: { ...preferredSchedule.facts.participation, conflict },
      publishedStatus,
      timeline,
      scheduleSource: preferredSchedule.facts.officialSchedule,
    }
  })
}

export function alertIdentity(snapshot) {
  const identity = snapshot?.opportunityIdentity
  const keys = {}
  for (const [key, entry] of Object.entries(identity?.entries ?? {})) {
    const [collector, external] = JSON.parse(key)
    keys[legacyKey(collector, external)] = resolveIdentity(identity, entry.id)
    keys[key] = resolveIdentity(identity, entry.id)
  }
  for (const id of Object.keys(identity?.redirects ?? {})) keys[id] = resolveIdentity(identity, id)
  return keys
}
