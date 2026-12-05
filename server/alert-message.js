import { deadlineDay, displayDeadline, displayOpportunityDate } from './opportunities.js'

const searchEmailLimit = 50
const followEmailLimit = 100
// Leave room for the envelope and JSON escaping under the Apps Script relay's 160,000-character limit.
const emailBodyBytes = 145_000
const numbers = new Intl.NumberFormat('pt-BR')
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const escape = value => String(value).replace(/[&<>"']/g, character => entities[character])
const compact = value => typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim() : ''

function excerpt(value, limit) {
  const text = compact(value)
  if (text.length <= limit) return text
  const cut = text.slice(0, limit)
  const lastSpace = cut.lastIndexOf(' ')
  return (lastSpace >= limit * 0.7 ? cut.slice(0, lastSpace) : cut).trimEnd() + '…'
}

function sourceGroups(results, limit) {
  const groups = new Map()
  for (const [index, { item, source, open, statusText, deadline: calculatedDeadline, day }] of results.entries()) {
    if (!groups.has(source.id)) groups.set(source.id, { name: source.name, count: 0, entries: [] })
    const group = groups.get(source.id)
    group.count++
    if (index >= limit) continue
    const deadline = item.participation ? (calculatedDeadline ? displayOpportunityDate(calculatedDeadline) : 'Sem prazo informado')
      : displayDeadline(item.deadline)
    const statusLabel = compact(statusText ?? item.statusLabel)
    const url = new URL(item.url)
    group.entries.push({
      title: excerpt(item.title, 220),
      open,
      status: item.participation ? statusLabel : open ? 'Inscrições abertas' : item.submissionsOpen ? 'Prazo encerrado' : statusLabel || 'Sem inscrições abertas',
      deadline: deadline === 'Sem prazo informado' ? (/^fluxo contínuo$/i.test(statusLabel) ? statusLabel : deadline) : 'Prazo até ' + deadline,
      day: day || (!item.participation && deadlineDay(item.deadline)) || '9999',
      objective: excerpt(item.objective, 260),
      modality: excerpt(item.details?.Modalidade, 180),
      url: ['http:', 'https:'].includes(url.protocol) ? url.href : '',
    })
  }
  for (const group of groups.values()) {
    group.entries.sort((a, b) => Number(b.open) - Number(a.open) || a.day.localeCompare(b.day))
  }
  return [...groups.values()]
}

function opportunityCard({ title, status, deadline, objective, modality, url }) {
  const description = objective ? escape(objective) : modality ? '<strong>Modalidade</strong> · ' + escape(modality) : ''
  return `<tr><td style="padding:0 0 10px">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;background:#fff;border:1px solid #dedce8;border-radius:12px"><tr>
      <td style="padding:16px 17px;font-family:Arial,sans-serif;word-break:break-word">
        <p style="margin:0 0 7px;color:#555369;font-size:13px;line-height:1.45"><strong>${escape(deadline)}</strong> &nbsp;·&nbsp; ${escape(status)}</p>
        <h3 style="margin:0;color:#25243a;font-size:17px;line-height:1.35">${escape(title)}</h3>
        ${description ? `<p style="margin:8px 0 0;color:#4b4a60;font-size:15px;line-height:1.5">${description}</p>` : ''}
        ${url ? `<p style="margin:10px 0 0"><a href="${escape(url)}" style="color:#49387d;font-size:14px;font-weight:bold;text-decoration:underline">Ver oportunidade oficial</a></p>` : ''}
      </td>
    </tr></table>
  </td></tr>`
}

export function alertMessage(options) {
  const { alert, results } = options
  let limit = Math.min(results.length, alert.query ? searchEmailLimit : followEmailLimit)
  let message = renderAlert(options, limit)
  while (limit && Buffer.byteLength(JSON.stringify(message)) > emailBodyBytes) {
    limit = Math.floor(limit / 2)
    message = renderAlert(options, limit)
  }
  return message
}

function renderAlert({ alert, results, baseUrl, day, checkedNames, skippedNames, batchId }, limit) {
  const panelUrl = new URL(batchId ? '/#analises?lote=' + encodeURIComponent(batchId) : '/#painel', baseUrl).href
  const action = batchId ? 'Ver todas as oportunidades deste alerta' : 'Abrir o Painel e gerenciar alertas'
  const date = day.split('-').reverse().join('/')
  const following = !alert.query
  const type = following ? 'Fonte seguida' : 'Alerta de busca'
  const groups = sourceGroups(results, limit)
  const total = numbers.format(results.length)
  const headline = total + (results.length === 1 ? ' nova oportunidade' : ' novas oportunidades')
  const sourceNames = groups.map(group => group.name).join(', ')
  const searched = checkedNames.join(', ')
  const skipped = skippedNames.join(', ')
  const availability = alert.open_only ? 'Aceitando propostas ou inscrições' : 'Todas as situações'
  const scope = alert.source_id ? (checkedNames[0] ?? alert.source_id) : 'Todas as fontes do perfil'
  const overflow = results.length > limit ? `Este e-mail lista ${limit} de ${total} oportunidades. Abra o Radar para consultar a lista completa.` : ''
  const fields = following ? [
    ...(skipped ? [['Portais aguardando atualização', skipped]] : []),
  ] : [
    ['Escopo', scope], ['Disponibilidade', availability],
    ...(!alert.source_id ? [['Fontes consultadas', searched]] : []),
    ...(skipped ? [['Fontes aguardando atualização', skipped]] : []),
  ]
  const text = [
    `Radar de Oportunidades — ${date}\n${headline}`,
    [`${type}: ${following ? scope : alert.query}`, ...fields.map(([label, value]) => `${label}: ${value}`)].join('\n'),
    `Fontes com novidades: ${sourceNames}`,
    ...groups.filter(group => group.entries.length).map(group => [
      `${group.name} (${numbers.format(group.count)})`,
      ...group.entries.map(entry => [
        entry.title, entry.deadline + ' · ' + entry.status, entry.objective || (entry.modality && 'Modalidade: ' + entry.modality), entry.url,
      ].filter(Boolean).join('\n')),
    ].join('\n\n')),
    overflow,
    `${action}\n${panelUrl}`,
  ].filter(Boolean).join('\n\n')
  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(headline)} no Radar</title></head>
<body style="margin:0;padding:0;background:#eeedf3;color:#25243a;font-family:Arial,sans-serif">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all">${escape(headline + ' em ' + sourceNames)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eeedf3"><tr><td align="center" style="padding:16px 10px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;table-layout:fixed;text-align:left">
    <tr><td style="background:#28223f;border-top:5px solid #9582ce;border-radius:14px 14px 0 0;padding:22px 20px;color:#fff">
      <p style="margin:0 0 13px;color:#ddd3fb;font-size:12px;font-weight:bold;letter-spacing:0.6px">RADAR DE OPORTUNIDADES &nbsp;·&nbsp; ${escape(date)}</p>
      <h1 style="margin:0;font-size:32px;line-height:1.12">${escape(headline)}</h1>
      <p style="margin:9px 0 0;color:#e8e0fb;font-size:15px;line-height:1.45;word-break:break-word">${escape(sourceNames)}</p>
    </td></tr>
    <tr><td style="background:#f9f7fd;padding:19px 20px;border-bottom:1px solid #dedce8;word-break:break-word">
      <h2 style="margin:0 0 8px;font-size:16px">${type}</h2>
      <p style="margin:0 0 11px;padding:9px 10px;background:#eee9fa;border-radius:6px;color:#3b2d63;font:14px/1.5 Arial,sans-serif">${escape(following ? scope : alert.query)}</p>
      ${fields.map(([label, value]) => `<p style="margin:4px 0;color:#4b4a60;font-size:13px;line-height:1.45"><strong>${escape(label)}</strong> · ${escape(value)}</p>`).join('')}
    </td></tr>
    ${groups.filter(group => group.entries.length).map(group => `<tr><td style="padding:20px 3px 0">
      <h2 style="margin:0 0 9px 4px;color:#362a58;font-size:18px;line-height:1.4">${escape(group.name)}
        <span style="display:inline-block;background:#e4dcf6;color:#3e3065;border-radius:12px;padding:2px 8px;font-size:12px;vertical-align:middle">${numbers.format(group.count)} ${group.count === 1 ? 'nova' : 'novas'}</span>
      </h2>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed">${group.entries.map(opportunityCard).join('')}</table>
    </td></tr>`).join('')}
    <tr><td style="padding:10px 20px 16px;text-align:center;color:#555369">
      ${overflow ? `<p style="margin:0 0 12px;font-size:14px;line-height:1.45">${escape(overflow)}</p>` : ''}
      <a href="${escape(panelUrl)}" style="display:inline-block;background:#49387d;border-radius:8px;padding:12px 16px;color:#fff;font-size:14px;font-weight:bold;text-decoration:none">${action}</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`
  return { text, html }
}
