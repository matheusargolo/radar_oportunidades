import { sessionCookie, sessionToken } from './auth.js'

export async function readBody(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '')) {
    throw Object.assign(new Error('Envie os dados em JSON.'), { statusCode: 415 })
  }
  const chunks = []
  let bytes = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length
    if (bytes > 8192) {
      request.resume()
      throw Object.assign(new Error('Dados excedem o tamanho permitido.'), { statusCode: 413 })
    }
    chunks.push(chunk)
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (body && typeof body === 'object' && !Array.isArray(body)) return body
  } catch {}
  throw Object.assign(new Error('Dados inválidos.'), { statusCode: 400 })
}

export function sameOrigin(request) {
  if (request.headers['sec-fetch-site'] === 'cross-site') return false
  const origin = request.headers.origin
  if (!origin) return true
  try { return new URL(origin).host === request.headers.host } catch { return false }
}

async function deliver(send, recipient, kind, response, json) {
  try {
    await send({ ...recipient, kind })
    json(response, 202, { ok: true, ...(recipient.expiresAt && { expiresAt: recipient.expiresAt }) })
  } catch {
    json(response, 502, { error: 'O servidor de e-mail não aceitou a mensagem. Tente novamente.' })
  }
}

export function authRoutes(auth, availableSourceIds, json, sendReset, publicSourceId) {
  const attempts = new Map()
  const windowMs = 5 * 60 * 1000
  const profileUser = user => user?.sourceIds
    ? { ...user, sourceIds: [...new Set(user.sourceIds.map(publicSourceId).filter(id => availableSourceIds.has(id)))] }
    : user

  return async (path, request, response, user) => {
    const method = request.method
    const token = sessionToken(request)
    if (method === 'GET' && path === '/api/session') {
      json(response, 200, { user: profileUser(user) })
      return true
    }
    if (method === 'POST' && path === '/api/session') {
      const now = Date.now()
      for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key)
      const address = 'login:' + request.socket.remoteAddress
      const attempt = attempts.get(address) || { count: 0, until: now + windowMs }
      if (attempt.count >= 12) {
        response.setHeader('Retry-After', String(Math.ceil((attempt.until - now) / 1000)))
        json(response, 429, { error: 'Muitas tentativas. Aguarde alguns minutos.' })
        return true
      }
      const { login, password } = await readBody(request)
      attempt.count++
      attempts.set(address, attempt)
      const session = await auth.login(login, password)
      if (session?.pending) {
        json(response, 403, { error: 'Seu cadastro aguarda aprovação de um administrador.' })
      } else if (session) {
        attempts.delete(address)
        await auth.logout(token)
        response.setHeader('Set-Cookie', sessionCookie(session.token))
        json(response, 200, { user: profileUser(session.user) })
      } else {
        json(response, 401, { error: 'Identificação ou senha incorreta.' })
      }
      return true
    }
    if (method === 'DELETE' && path === '/api/session') {
      await auth.logout(token)
      response.setHeader('Set-Cookie', sessionCookie())
      json(response, 200, { user: null })
      return true
    }
    if (method === 'POST' && path === '/api/recovery') {
      const { email } = await readBody(request)
      const key = 'recovery:' + request.socket.remoteAddress
      const now = Date.now()
      for (const [id, entry] of attempts) if (entry.until <= now) attempts.delete(id)
      const attempt = attempts.get(key) || { count: 0, until: now + windowMs }
      if (attempt.count >= 6) {
        json(response, 429, { error: 'Muitos pedidos. Aguarde alguns minutos.' })
      } else if (!sendReset) {
        json(response, 503, { error: 'A recuperação por e-mail ainda não está configurada nesta instalação.' })
      } else {
        attempt.count++
        attempts.set(key, attempt)
        const reset = await auth.issueReset(email)
        if (reset) void sendReset(reset).catch(() => console.error('Falha no envio do e-mail de recuperação.'))
        json(response, 202, { ok: true })
      }
      return true
    }
    if (method === 'POST' && path === '/api/recovery/reset') {
      const { token, password } = await readBody(request)
      if (await auth.resetPassword(token, password)) json(response, 200, { ok: true })
      else json(response, 400, { error: 'Link inválido ou expirado, ou senha fora dos limites de 14 a 128 caracteres.' })
      return true
    }
    if (method === 'POST' && path === '/api/registration') {
      const { email, name, password } = await readBody(request)
      const now = Date.now()
      for (const [id, entry] of attempts) if (entry.until <= now) attempts.delete(id)
      const key = 'registration:' + request.socket.remoteAddress
      const attempt = attempts.get(key) || { count: 0, until: now + windowMs }
      if (attempt.count >= 6) {
        json(response, 429, { error: 'Muitos cadastros. Aguarde alguns minutos.' })
      } else {
        attempt.count++
        attempts.set(key, attempt)
        const result = await auth.register(email, name, password)
        if (result.code === 400) json(response, 400, { error: result.error })
        else json(response, 202, { ok: true })
      }
      return true
    }
    if (method === 'POST' && path === '/api/invitations/accept') {
      const { token, password } = await readBody(request)
      const accepted = await auth.acceptInvitation(token, password)
      json(response, accepted ? 200 : 400, accepted ? { ok: true } : { error: 'Convite inválido ou expirado, ou senha fora dos limites de 14 a 128 caracteres.' })
      return true
    }
    if (method === 'POST' && path === '/api/profile/email/confirm') {
      const { token } = await readBody(request)
      const confirmed = await auth.confirmEmail(token)
      json(response, confirmed ? 200 : 400, confirmed ? { ok: true } : { error: 'Link inválido, expirado ou e-mail já utilizado.' })
      return true
    }
    if (!user) return false
    if (path === '/api/profile/api-token') {
      if (method === 'GET') json(response, 200, await auth.apiTokenStatus(user.id))
      else if (method === 'PUT') {
        const issued = await auth.rotateApiToken(user.id, token)
        if (issued) json(response, 200, issued)
        else json(response, 401, { error: 'Entre novamente para gerar o token.' })
      } else if (method === 'DELETE') {
        await auth.revokeApiToken(user.id)
        response.writeHead(204, { 'Cache-Control': 'no-store' }).end()
      } else {
        response.setHeader('Allow', 'GET, PUT, DELETE')
        json(response, 405, { error: 'Método não permitido.' })
      }
      return true
    }
    if (method === 'PUT' && path === '/api/profile') {
      const { name } = await readBody(request)
      const updated = await auth.setName(user.id, name)
      json(response, updated ? 200 : 400, updated ? { user: profileUser(updated) } : { error: 'Informe um nome válido.' })
      return true
    }
    if (method === 'PUT' && path === '/api/profile/email') {
      const { email, password } = await readBody(request)
      if (!sendReset) {
        json(response, 503, { error: 'O envio de e-mail ainda não está configurado nesta instalação.' })
        return true
      }
      const result = await auth.issueEmailChange(user.id, email, password)
      if (result.error) json(response, result.code, { error: result.error })
      else await deliver(sendReset, result, 'email', response, json)
      return true
    }
    if (path === '/api/admin/invitations') {
      if (user.role !== 'admin') {
        json(response, 403, { error: 'Acesso reservado a administradores.' })
      } else if (method === 'GET') {
        json(response, 200, { invitations: await auth.listInvitations() })
      } else if (method === 'DELETE') {
        const { email } = await readBody(request)
        const removed = await auth.cancelInvitation(user.id, email)
        json(response, removed ? 200 : 404, removed ? { invitations: await auth.listInvitations() } : { error: 'Convite não encontrado.' })
      } else if (method === 'POST') {
        const { email, name } = await readBody(request)
        if (!sendReset) json(response, 503, { error: 'O envio de e-mail ainda não está configurado nesta instalação.' })
        else {
          const result = await auth.invite(user.id, email, name)
          if (result.error) json(response, result.code, { error: result.error })
          else await deliver(sendReset, result, 'invitation', response, json)
        }
      } else return false
      return true
    }
    if (method === 'PUT' && path === '/api/profile/sources') {
      const { sourceIds } = await readBody(request)
      const normalized = Array.isArray(sourceIds) ? sourceIds.map(publicSourceId) : []
      if (!normalized.length || !normalized.every(id => availableSourceIds.has(id))) {
        json(response, 400, { error: 'Escolha pelo menos uma fonte disponível.' })
      } else {
        json(response, 200, { user: await auth.setSources(user.id, [...new Set(normalized)]) })
      }
      return true
    }
    if (method === 'PUT' && path === '/api/profile/password') {
      const { oldPassword, password } = await readBody(request)
      if (await auth.changePassword(user.id, oldPassword, password, token)) {
        json(response, 200, { ok: true })
      } else {
        json(response, 400, { error: 'Confira a senha atual e use de 14 a 128 caracteres na nova senha.' })
      }
      return true
    }
    const account = path.match(/^\/api\/admin\/users(?:\/(\d+))?$/)
    if (account) {
      if (user.role !== 'admin') {
        json(response, 403, { error: 'Acesso reservado a administradores.' })
      } else if (method === 'GET' && !account[1]) {
        json(response, 200, { users: await auth.listUsers() })
      } else if (method === 'PATCH' && account[1]) {
        const { action } = await readBody(request)
        if (await auth.changeAccess(user.id, Number(account[1]), action)) json(response, 200, { users: await auth.listUsers() })
        else json(response, 400, { error: 'A alteração não pôde ser aplicada a essa conta.' })
      } else if (method === 'POST' && !account[1]) {
        const { email, name } = await readBody(request)
        const result = await auth.createResearcher(email, name)
        json(response, result.code || 201, result)
      } else return false
      return true
    }
    return false
  }
}
