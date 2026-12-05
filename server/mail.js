import nodemailer from 'nodemailer'
import { googleMailTransport } from './google-mail.js'

function smtpTransport(env) {
  if (!env.RADAR_SMTP_HOST) return null
  const secure = env.RADAR_SMTP_SECURE === '1'
  return nodemailer.createTransport({
    host: env.RADAR_SMTP_HOST,
    port: Number(env.RADAR_SMTP_PORT || (secure ? 465 : 587)),
    secure,
    requireTLS: env.RADAR_SMTP_REQUIRE_TLS === '1',
    auth: env.RADAR_SMTP_USER ? { user: env.RADAR_SMTP_USER, pass: env.RADAR_SMTP_PASSWORD } : undefined,
    connectionTimeout: 8000,
    socketTimeout: 10000,
  })
}

export function createMailer(env = process.env) {
  const transport = env.RADAR_GOOGLE_MAIL_URL || env.RADAR_GOOGLE_MAIL_KEY
    ? googleMailTransport(env.RADAR_GOOGLE_MAIL_URL, env.RADAR_GOOGLE_MAIL_KEY)
    : smtpTransport(env)
  if (!transport) return null
  const base = new URL(env.RADAR_BASE_URL || 'http://localhost:3000')
  const messages = {
    reset: ['redefinir', 'Redefinição de senha do Radar', 'Abra o link para redefinir sua senha. Ele vale por 30 minutos e só pode ser usado uma vez.'],
    invitation: ['convite', 'Convite para o Radar de Oportunidades', 'Abra o link para aceitar o convite e criar sua senha. Ele vale por 72 horas e só pode ser usado uma vez.'],
    email: ['confirmar-email', 'Confirme seu novo e-mail no Radar', 'Confirme o novo e-mail no endereço abaixo. Ele vale por 30 minutos e só pode ser usado uma vez.'],
  }
  const from = env.RADAR_MAIL_FROM || 'Radar de Oportunidades <radar@example.invalid>'
  return async ({ email, token, kind = 'reset', subject, text, html }) => {
    if (kind !== 'notification') {
      const [parameter, accountSubject, body] = messages[kind]
      const url = new URL('/', base)
      url.hash = parameter + '=' + token
      subject = accountSubject
      text = body + '\n\n' + url.href
    }
    await transport.sendMail({ from, to: email, subject, text, html: kind === 'notification' ? html : undefined })
  }
}
