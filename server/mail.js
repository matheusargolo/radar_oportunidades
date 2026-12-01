import nodemailer from 'nodemailer'

export function createMailer(env = process.env) {
  if (!env.RADAR_SMTP_HOST) return null
  const secure = env.RADAR_SMTP_SECURE === '1'
  const transport = nodemailer.createTransport({
    host: env.RADAR_SMTP_HOST,
    port: Number(env.RADAR_SMTP_PORT || (secure ? 465 : 587)),
    secure,
    requireTLS: env.RADAR_SMTP_REQUIRE_TLS === '1',
    auth: env.RADAR_SMTP_USER ? { user: env.RADAR_SMTP_USER, pass: env.RADAR_SMTP_PASSWORD } : undefined,
    connectionTimeout: 8000,
    socketTimeout: 10000,
  })
  const base = new URL(env.RADAR_BASE_URL || 'http://localhost:3000')
  return async ({ email, token }) => {
    const url = new URL('/', base)
    url.hash = 'redefinir=' + token
    await transport.sendMail({
      from: env.RADAR_MAIL_FROM || 'Radar de Oportunidades <radar@example.invalid>',
      to: email,
      subject: 'Redefinição de senha do Radar de Oportunidades',
      text: 'Abra o endereço abaixo para definir uma nova senha. O link vale por 30 minutos e pode ser usado uma vez.\n\n' + url.href,
    })
  }
}
