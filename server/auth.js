import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { catalogDatabase, database } from './database.js'
import { promisify } from 'node:util'
import { alertRepository, alertSchema } from './alert-repository.js'
import { analysisRepository, analysisSchema } from './analysis.js'

const derive = promisify(scrypt)
const sessionSeconds = 7 * 86400
const validToken = token => typeof token === 'string' && /^[a-f0-9]{64}$/.test(token)
const invitationMs = 72 * 3600 * 1000
const resetMs = 30 * 60 * 1000
const apiTokenMs = 90 * 86400 * 1000
const digest = value => createHash('sha256').update(value).digest('hex')
const normalize = value => typeof value === 'string' ? value.trim().toLowerCase() : ''
const validEmail = value => value.length <= 254 && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value)
export const validPassword = value => typeof value === 'string' && value.length >= 14 && value.length <= 128
export const newPassword = () => randomBytes(24).toString('base64url')

async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return salt + ':' + (await derive(password, salt, 64)).toString('hex')
}

async function matches(password, saved) {
  const computed = await hashPassword(password, saved?.split(':')[0] || '6cb098672a77408594257d3430c1960b')
  return !!saved && timingSafeEqual(Buffer.from(computed), Buffer.from(saved))
}

function publicUser(row) {
  return { id: row.id, login: row.login, name: row.name, role: row.role, sourceIds: row.source_ids === null ? null : JSON.parse(row.source_ids), disabled: !!row.disabled, pending: !row.approved }
}

export function sessionCookie(token = '', secure = process.env.RADAR_SECURE_COOKIE === '1') {
  return `radar_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? sessionSeconds : 0}${secure ? '; Secure' : ''}`
}

export function sessionToken(request) {
  return request.headers.cookie?.match(/(?:^|;\s*)radar_session=([a-f0-9]{64})(?:;|$)/)?.[1] || ''
}

export async function createAuth(directory = process.env.DATA_DIR || 'data', storage = catalogDatabase(directory)) {
  if (!storage) mkdirSync(directory, { recursive: true })
  const db = database(storage ?? { url: pathToFileURL(join(directory, 'accounts.sqlite')).href })
  try {
    await db.transaction(async db => {
      await db.batch(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, login TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'researcher')),
      password_hash TEXT NOT NULL, source_ids TEXT, disabled INTEGER NOT NULL DEFAULT 0, approved INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS api_tokens (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS invitations (
      login TEXT PRIMARY KEY, name TEXT NOT NULL, token_hash TEXT UNIQUE NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS email_changes (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      login TEXT NOT NULL, token_hash TEXT UNIQUE NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS resets (
      token_hash TEXT PRIMARY KEY, user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL
    );
      `.trim().split(';').map(statement => statement.trim()).filter(Boolean))
      const columns = await db.all('PRAGMA table_info(users)')
      if (!columns.some(column => column.name === 'approved')) {
        await db.run('ALTER TABLE users ADD COLUMN approved INTEGER NOT NULL DEFAULT 1')
      }
      const hasNotificationHistory = await db.get("SELECT 1 FROM sqlite_schema WHERE name='radar_alert_notified'")
      await db.batch(alertSchema)
      if (!hasNotificationHistory) {
        await db.run(`INSERT OR IGNORE INTO radar_alert_notified (user_id, opportunity_key)
          SELECT b.user_id, k.value FROM radar_alert_batches b, json_each(b.opportunity_keys) k
          WHERE b.state IN ('sending', 'mail-accepted', 'mail-uncertain')`)
      }
      await db.batch(analysisSchema)
      await db.run('CREATE TABLE IF NOT EXISTS request_limits (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires_at INTEGER NOT NULL)')
      const alertMailColumns = await db.all('PRAGMA table_info(radar_alert_mail)')
      if (!alertMailColumns.some(column => column.name === 'html')) {
        await db.run('ALTER TABLE radar_alert_mail ADD COLUMN html TEXT')
      }
      if (!alertMailColumns.some(column => column.name === 'batch_id')) {
        await db.run('ALTER TABLE radar_alert_mail ADD COLUMN batch_id TEXT')
      }
      const batchColumns = await db.all('PRAGMA table_info(radar_alert_batches)')
      if (!batchColumns.some(column => column.name === 'source_id')) {
        await db.run('ALTER TABLE radar_alert_batches ADD COLUMN source_id TEXT')
      }
    })
  } catch (error) {
    db.close()
    throw error
  }

  async function isAdmin(db, id) {
    return Boolean(await db.get("SELECT id FROM users WHERE id=? AND role='admin' AND disabled=0 AND approved=1", id))
  }

  async function createAccount(email, fullName, role, password) {
    const login = normalize(email)
    const name = typeof fullName === 'string' ? fullName.trim() : ''
    if (!validEmail(login) || !name || name.length > 120 || !validPassword(password)) {
      return { error: 'Informe nome e e-mail válidos e uma senha de 14 a 128 caracteres.', code: 400 }
    }
    const saved = await hashPassword(password)
    const inserted = role === 'admin'
      ? await db.run("INSERT INTO users(login, name, role, password_hash) SELECT ?, ?, 'admin', ? WHERE NOT EXISTS (SELECT id FROM users)", login, name, saved)
      : await db.run("INSERT INTO users(login, name, role, password_hash, approved) SELECT ?, ?, 'researcher', ?, ? WHERE NOT EXISTS (SELECT 1 FROM invitations WHERE login=? AND expires_at>?) ON CONFLICT(login) DO NOTHING", login, name, saved, role === 'pending' ? 0 : 1, login, Date.now())
    if (!inserted.changes) return { error: role === 'admin' ? 'A instalação já possui contas.' : 'Já existe uma conta com esse e-mail.', code: 409 }
    return { login, password }
  }

  async function user(token) {
    if (!token) return null
    const row = await db.get('SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id WHERE token_hash = ? AND expires_at > ? AND users.disabled = 0 AND users.approved = 1', digest(token), Date.now())
    return row ? publicUser(row) : null
  }

  async function login(identifier, password) {
    if (typeof password !== 'string' || password.length > 128) return null
    const row = await db.get('SELECT * FROM users WHERE login = ?', normalize(identifier))
    if (!await matches(password, row?.password_hash) || row.disabled) return null
    if (!row.approved) return { pending: true }
    const now = Date.now()
    const token = randomBytes(32).toString('hex')
    await db.run('DELETE FROM sessions WHERE expires_at <= ?', now)
    const session = await db.run('INSERT INTO sessions (token_hash, user_id, expires_at) SELECT ?, id, ? FROM users WHERE id = ? AND disabled = 0 AND approved = 1 AND login = ? AND password_hash = ?', digest(token), now + sessionSeconds * 1000, row.id, row.login, row.password_hash)
    return session.changes ? { token, user: await user(token) } : null
  }

  async function logout(token) {
    if (token) await db.run('DELETE FROM sessions WHERE token_hash = ?', digest(token))
  }

  async function apiUser(token) {
    if (!validToken(token)) return null
    const row = await db.get('SELECT users.* FROM api_tokens JOIN users ON users.id = api_tokens.user_id WHERE token_hash = ? AND expires_at > ? AND disabled = 0 AND approved = 1', digest(token), Date.now())
    return row ? publicUser(row) : null
  }

  async function apiTokenStatus(id) {
    const row = await db.get('SELECT expires_at FROM api_tokens WHERE user_id = ? AND expires_at > ?', id, Date.now())
    return { expiresAt: row ? new Date(row.expires_at).toISOString() : null }
  }

  async function rotateApiToken(id, session) {
    const token = randomBytes(32).toString('hex')
    const now = Date.now()
    const expiresAt = now + apiTokenMs
    const result = await db.run(`INSERT INTO api_tokens (user_id, token_hash, expires_at)
      SELECT users.id, ?, ? FROM users JOIN sessions ON sessions.user_id = users.id
      WHERE users.id = ? AND disabled = 0 AND approved = 1 AND sessions.token_hash = ? AND sessions.expires_at > ?
      ON CONFLICT(user_id) DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at`,
    digest(token), expiresAt, id, digest(session), now)
    return result.changes ? { token, expiresAt: new Date(expiresAt).toISOString() } : null
  }

  async function revokeApiToken(id) {
    await db.run('DELETE FROM api_tokens WHERE user_id = ?', id)
  }

  async function setSources(id, sourceIds) {
    await db.run('UPDATE users SET source_ids = ? WHERE id = ?', JSON.stringify(sourceIds), id)
    return publicUser(await db.get('SELECT * FROM users WHERE id = ?', id))
  }

  async function changePassword(id, oldPassword, nextPassword, token) {
    const row = await db.get('SELECT password_hash FROM users WHERE id = ? AND disabled = 0', id)
    if (!validPassword(nextPassword) || typeof oldPassword !== 'string' || oldPassword.length > 128 || !await matches(oldPassword, row?.password_hash)) return false
    const saved = await hashPassword(nextPassword)
    return db.transaction(async db => {
      if (!(await db.run('UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ? AND disabled = 0', saved, id, row.password_hash)).changes) return false
      await db.run('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', id, digest(token))
      await db.run('DELETE FROM api_tokens WHERE user_id = ?', id)
      await db.run('DELETE FROM resets WHERE user_id = ?', id)
      await db.run('DELETE FROM email_changes WHERE user_id = ?', id)
      return true
    })
  }

  async function issueReset(email) {
    return db.transaction(async tx => {
      const row = await tx.get('SELECT id, login FROM users WHERE login = ? AND disabled = 0 AND approved = 1', normalize(email))
      if (!row) return null
      const token = randomBytes(32).toString('hex')
      await tx.run('INSERT INTO resets VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at', digest(token), row.id, Date.now() + resetMs)
      return { email: row.login, token }
    })
  }

  async function resetPassword(token, password) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || !validPassword(password)) return false
    const hash = digest(token)
    const exists = await db.get('SELECT user_id FROM resets WHERE token_hash = ? AND expires_at > ?', hash, Date.now())
    if (!exists) return false
    const saved = await hashPassword(password)
    return db.transaction(async db => {
      const reset = await db.get('DELETE FROM resets WHERE token_hash = ? AND expires_at > ? RETURNING user_id', hash, Date.now())
      if (!reset) return false
      if (!(await db.run('UPDATE users SET password_hash = ? WHERE id = ? AND disabled = 0', saved, reset.user_id)).changes) return false
      await db.run('DELETE FROM sessions WHERE user_id = ?', reset.user_id)
      await db.run('DELETE FROM api_tokens WHERE user_id = ?', reset.user_id)
      await db.run('DELETE FROM email_changes WHERE user_id = ?', reset.user_id)
      return true
    })
  }

  async function limitRequest(action, address, account, limit) {
    const now = Date.now()
    const expires = now + 5 * 60_000
    const key = digest([action, address, normalize(account).slice(0, 254)].join('\n'))
    const network = digest([action, address].join('\n'))
    return db.transaction(async tx => {
      await tx.run('DELETE FROM request_limits WHERE expires_at<=?', now)
      for (const [bucket, cap] of [[key, limit], [network, limit * 5]]) {
        const row = await tx.get(`INSERT INTO request_limits VALUES (?, 1, ?)
          ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts, expires_at`, bucket, expires)
        if (row.attempts > cap) return Math.max(1, Math.ceil((row.expires_at - now) / 1000))
      }
      return 0
    })
  }

  async function listUsers() {
    return (await db.all('SELECT id, login, name, role, disabled, approved, source_ids FROM users ORDER BY name, login')).map(publicUser)
  }

  async function changeAccess(actor, id, action) {
    if (!Number.isSafeInteger(id) || id === actor || !['promote', 'demote', 'disable', 'enable', 'approve'].includes(action)) return false
    return db.transaction(async db => {
      if (!await isAdmin(db, actor)) return false
      const setting = action === 'promote' ? "role = 'admin'" : action === 'demote' ? "role = 'researcher'" : action === 'disable' ? 'disabled = 1' : action === 'approve' ? 'approved = 1' : 'disabled = 0'
      const predicate = action === 'approve' ? ' AND approved = 0 AND disabled = 0' : action === 'promote' ? ' AND approved = 1 AND disabled = 0' : ''
      if (!(await db.run('UPDATE users SET ' + setting + ' WHERE id = ?' + predicate, id)).changes) return false
      if (action === 'disable') {
        await db.run('DELETE FROM sessions WHERE user_id = ?', id)
        await db.run('DELETE FROM api_tokens WHERE user_id = ?', id)
        await db.run('DELETE FROM resets WHERE user_id = ?', id)
        await db.run('DELETE FROM email_changes WHERE user_id = ?', id)
      }
      return true
    })
  }

  async function invite(actor, email, fullName) {
    const login = normalize(email)
    const name = typeof fullName === 'string' ? fullName.trim() : ''
    if (!validEmail(login) || !name || name.length > 120) return { code: 400, error: 'Informe nome e e-mail válidos.' }
    return db.transaction(async db => {
      if (!await isAdmin(db, actor)) return { code: 403, error: 'Acesso reservado a administradores.' }
      if (await db.get('SELECT id FROM users WHERE login = ?', login)) return { code: 409, error: 'Já existe uma conta com esse e-mail. Veja a lista de usuários.' }
      const token = randomBytes(32).toString('hex')
      const expiresAt = Date.now() + invitationMs
      await db.run('INSERT INTO invitations VALUES (?, ?, ?, ?) ON CONFLICT(login) DO UPDATE SET name=excluded.name, token_hash=excluded.token_hash, expires_at=excluded.expires_at', login, name, digest(token), expiresAt)
      return { email: login, token, expiresAt }
    })
  }

  async function hasActiveInvitation(db, login) {
    return Boolean(await db.get('SELECT login FROM invitations WHERE login = ? AND expires_at > ?', login, Date.now()))
  }

  async function listInvitations() {
    return await db.all('SELECT login, name, expires_at AS expiresAt FROM invitations ORDER BY expires_at DESC')
  }

  async function cancelInvitation(actor, email) {
    return db.transaction(async db => await isAdmin(db, actor) && (await db.run('DELETE FROM invitations WHERE login = ?', normalize(email))).changes === 1)
  }

  async function acceptInvitation(token, password) {
    if (!validToken(token) || !validPassword(password)) return false
    const hash = digest(token)
    if (!await db.get('SELECT login FROM invitations WHERE token_hash = ? AND expires_at > ?', hash, Date.now())) return false
    const saved = await hashPassword(password)
    return db.transaction(async db => {
      const row = await db.get('DELETE FROM invitations WHERE token_hash = ? AND expires_at > ? RETURNING login, name', hash, Date.now())
      return !!row && (await db.run("INSERT INTO users(login,name,role,password_hash) VALUES (?,?,'researcher',?) ON CONFLICT(login) DO NOTHING", row.login, row.name, saved)).changes === 1
    })
  }

  async function setName(id, value) {
    const name = typeof value === 'string' ? value.trim() : ''
    if (!name || name.length > 120) return null
    const row = await db.get('UPDATE users SET name = ? WHERE id = ? AND disabled = 0 RETURNING *', name, id)
    return row ? publicUser(row) : null
  }

  async function issueEmailChange(id, email, password) {
    const login = normalize(email)
    if (!validEmail(login) || typeof password !== 'string' || password.length > 128) return { code: 400, error: 'Confira o e-mail e a senha atual.' }
    const row = await db.get('SELECT login,password_hash FROM users WHERE id = ? AND disabled = 0', id)
    if (!await matches(password, row?.password_hash) || login === row.login) return { code: 400, error: 'Confira o novo e-mail e a senha atual.' }
    return db.transaction(async db => {
      if (!await db.get('SELECT id FROM users WHERE id=? AND login=? AND password_hash=? AND disabled=0', id, row.login, row.password_hash)) return { code: 409, error: 'Os dados da conta mudaram. Tente novamente.' }
      if (await db.get('SELECT id FROM users WHERE login = ?', login) || await hasActiveInvitation(db, login)) return { code: 409, error: 'Esse e-mail já está em uso ou tem um convite ativo.' }
      const token = randomBytes(32).toString('hex')
      await db.run('INSERT INTO email_changes VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET login=excluded.login, token_hash=excluded.token_hash, expires_at=excluded.expires_at', id, login, digest(token), Date.now() + resetMs)
      return { email: login, token }
    })
  }

  async function confirmEmail(token) {
    if (!validToken(token)) return false
    return db.transaction(async db => {
      const row = await db.get('DELETE FROM email_changes WHERE token_hash = ? AND expires_at > ? RETURNING user_id, login', digest(token), Date.now())
      if (!row || await db.get('SELECT id FROM users WHERE login=?', row.login) || await hasActiveInvitation(db, row.login)) return false
      if (!(await db.run('UPDATE users SET login=? WHERE id=? AND disabled=0', row.login, row.user_id)).changes) return false
      await db.run('DELETE FROM sessions WHERE user_id=?', row.user_id)
      await db.run('DELETE FROM api_tokens WHERE user_id=?', row.user_id)
      await db.run('DELETE FROM resets WHERE user_id=?', row.user_id)
      await db.run('DELETE FROM invitations WHERE login=?', row.login)
      return true
    })
  }

  return {
    alerts: alertRepository(db),
    analysis: analysisRepository(db),
    createAdmin: (email, name, password) => createAccount(email, name, 'admin', password),
    createResearcher: (email, name) => createAccount(email, name, 'researcher', newPassword()),
    register: (email, name, password) => createAccount(email, name, 'pending', password),
    invite, listInvitations, cancelInvitation, acceptInvitation, setName, issueEmailChange, confirmEmail,
    login, user, logout, setSources, changePassword, issueReset, resetPassword, listUsers, changeAccess, limitRequest,
    apiUser, apiTokenStatus, rotateApiToken, revokeApiToken,
    close: () => db.close(),
  }
}
