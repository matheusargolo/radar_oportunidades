const RADAR_KEY = '__RADAR_GOOGLE_MAIL_KEY__'

function doPost(event) {
  const payload = event && event.postData && event.postData.contents
  if (!payload || payload.length > 160000) return reply('invalid')
  let message
  try {
    message = JSON.parse(payload)
  } catch {
    return reply('invalid')
  }
  if (!message || !keyMatches(message.key)) return reply('denied')
  const { to, subject, text, html } = message
  if (typeof to !== 'string' || to.length > 254 || !/^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(to) ||
      typeof subject !== 'string' || !subject || subject.length > 250 || /[\r\n]/.test(subject) ||
      typeof text !== 'string' || !text || (html !== undefined && typeof html !== 'string')) {
    return reply('invalid')
  }
  try {
    if (MailApp.getRemainingDailyQuota() < 1) return reply('quota')
    MailApp.sendEmail({ to, subject, body: text, ...(html && { htmlBody: html }), name: 'Radar de Oportunidades' })
    return reply()
  } catch {
    return reply('uncertain')
  }
}

function keyMatches(key) {
  if (typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(RADAR_KEY) || key.length !== RADAR_KEY.length) return false
  let difference = 0
  for (let i = 0; i < key.length; i++) difference |= key.charCodeAt(i) ^ RADAR_KEY.charCodeAt(i)
  return difference === 0
}

function reply(error) {
  return ContentService.createTextOutput(JSON.stringify(error ? { ok: false, error } : { ok: true }))
    .setMimeType(ContentService.MimeType.JSON)
}
