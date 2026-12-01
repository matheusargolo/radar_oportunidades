import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const sessionSeconds = 7 * 86400
const validToken = token => typeof token === 'string' && /^[a-f0-9]{64}$/.test(token)
const invitationMs = 72 * 3600 * 1000
const resetMs = 30 * 60 * 1000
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

export function createAuth(directory = process.env.DATA_DIR || 'data') {
  mkdirSync(directory, { recursive: true })
  const db = new DatabaseSync(join(directory, 'accounts.sqlite'))
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=3000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, login TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'researcher')),
      password_hash TEXT NOT NULL, source_ids TEXT, disabled INTEGER NOT NULL DEFAULT 0, approved INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL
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
  `)

  function transaction(work) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  transaction(() => {
    if (!db.prepare('PRAGMA table_info(users)').all().some(column => column.name === 'approved')) {
      db.exec('ALTER TABLE users ADD COLUMN approved INTEGER NOT NULL DEFAULT 1')
    }
  })

  function isAdmin(id) {
    return !!db.prepare("SELECT id FROM users WHERE id=? AND role='admin' AND disabled=0 AND approved=1").get(id)
  }

  async function createAccount(email, fullName, role, password) {
    const login = normalize(email)
    const name = typeof fullName === 'string' ? fullName.trim() : ''
    if (!validEmail(login) || !name || name.length > 120 || !validPassword(password)) {
      return { error: 'Informe nome e e-mail válidos e uma senha de 14 a 128 caracteres.', code: 400 }
    }
    const saved = await hashPassword(password)
    const inserted = role === 'admin'
      ? db.prepare("INSERT INTO users(login, name, role, password_hash) SELECT ?, ?, 'admin', ? WHERE NOT EXISTS (SELECT id FROM users)").run(login, name, saved)
      : db.prepare("INSERT INTO users(login, name, role, password_hash, approved) SELECT ?, ?, 'researcher', ?, ? WHERE NOT EXISTS (SELECT 1 FROM invitations WHERE login=? AND expires_at>?) ON CONFLICT(login) DO NOTHING").run(login, name, saved, role === 'pending' ? 0 : 1, login, Date.now())
    if (!inserted.changes) return { error: role === 'admin' ? 'A instalação já possui contas.' : 'Já existe uma conta com esse e-mail.', code: 409 }
    return { login, password }
  }

  function user(token) {
    if (!token) return null
    const row = db.prepare('SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id WHERE token_hash = ? AND expires_at > ? AND users.disabled = 0 AND users.approved = 1').get(digest(token), Date.now())
    return row ? publicUser(row) : null
  }

  async function login(identifier, password) {
    if (typeof password !== 'string' || password.length > 128) return null
    const row = db.prepare('SELECT * FROM users WHERE login = ?').get(normalize(identifier))
    if (!await matches(password, row?.password_hash) || row.disabled) return null
    if (!row.approved) return { pending: true }
    const now = Date.now()
    const token = randomBytes(32).toString('hex')
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now)
    const session = db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) SELECT ?, id, ? FROM users WHERE id = ? AND disabled = 0 AND approved = 1 AND login = ? AND password_hash = ?').run(digest(token), now + sessionSeconds * 1000, row.id, row.login, row.password_hash)
    return session.changes ? { token, user: user(token) } : null
  }

  function logout(token) {
    if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(digest(token))
  }

  function setSources(id, sourceIds) {
    db.prepare('UPDATE users SET source_ids = ? WHERE id = ?').run(JSON.stringify(sourceIds), id)
    return publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id))
  }

  async function changePassword(id, oldPassword, nextPassword, token) {
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ? AND disabled = 0').get(id)
    if (!validPassword(nextPassword) || typeof oldPassword !== 'string' || oldPassword.length > 128 || !await matches(oldPassword, row?.password_hash)) return false
    const saved = await hashPassword(nextPassword)
    return transaction(() => {
      if (!db.prepare('UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ? AND disabled = 0').run(saved, id, row.password_hash).changes) return false
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(id, digest(token))
      db.prepare('DELETE FROM resets WHERE user_id = ?').run(id)
      db.prepare('DELETE FROM email_changes WHERE user_id = ?').run(id)
      return true
    })
  }

  function issueReset(email) {
    const row = db.prepare('SELECT id, login FROM users WHERE login = ? AND disabled = 0 AND approved = 1').get(normalize(email))
    if (!row) return null
    const token = randomBytes(32).toString('hex')
    db.prepare('INSERT INTO resets VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at')
      .run(digest(token), row.id, Date.now() + resetMs)
    return { email: row.login, token }
  }

  async function resetPassword(token, password) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || !validPassword(password)) return false
    const hash = digest(token)
    const exists = db.prepare('SELECT user_id FROM resets WHERE token_hash = ? AND expires_at > ?').get(hash, Date.now())
    if (!exists) return false
    const saved = await hashPassword(password)
    return transaction(() => {
      const reset = db.prepare('DELETE FROM resets WHERE token_hash = ? AND expires_at > ? RETURNING user_id').get(hash, Date.now())
      if (!reset) return false
      if (!db.prepare('UPDATE users SET password_hash = ? WHERE id = ? AND disabled = 0').run(saved, reset.user_id).changes) return false
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(reset.user_id)
      db.prepare('DELETE FROM email_changes WHERE user_id = ?').run(reset.user_id)
      return true
    })
  }

  function listUsers() {
    return db.prepare('SELECT id, login, name, role, disabled, approved, source_ids FROM users ORDER BY name, login').all().map(publicUser)
  }

  function changeAccess(actor, id, action) {
    if (!Number.isSafeInteger(id) || id === actor || !['promote', 'demote', 'disable', 'enable', 'approve'].includes(action)) return false
    return transaction(() => {
      if (!isAdmin(actor)) return false
      const setting = action === 'promote' ? "role = 'admin'" : action === 'demote' ? "role = 'researcher'" : action === 'disable' ? 'disabled = 1' : action === 'approve' ? 'approved = 1' : 'disabled = 0'
      const predicate = action === 'approve' ? ' AND approved = 0 AND disabled = 0' : action === 'promote' ? ' AND approved = 1 AND disabled = 0' : ''
      if (!db.prepare('UPDATE users SET ' + setting + ' WHERE id = ?' + predicate).run(id).changes) return false
      if (action === 'disable') {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id)
        db.prepare('DELETE FROM resets WHERE user_id = ?').run(id)
        db.prepare('DELETE FROM email_changes WHERE user_id = ?').run(id)
      }
      return true
    })
  }

  function invite(actor, email, fullName) {
    const login = normalize(email)
    const name = typeof fullName === 'string' ? fullName.trim() : ''
    if (!validEmail(login) || !name || name.length > 120) return { code: 400, error: 'Informe nome e e-mail válidos.' }
    return transaction(() => {
      if (!isAdmin(actor)) return { code: 403, error: 'Acesso reservado a administradores.' }
      if (db.prepare('SELECT id FROM users WHERE login = ?').get(login)) return { code: 409, error: 'Já existe uma conta com esse e-mail. Veja a lista de usuários.' }
      const token = randomBytes(32).toString('hex')
      const expiresAt = Date.now() + invitationMs
      db.prepare('INSERT INTO invitations VALUES (?, ?, ?, ?) ON CONFLICT(login) DO UPDATE SET name=excluded.name, token_hash=excluded.token_hash, expires_at=excluded.expires_at').run(login, name, digest(token), expiresAt)
      return { email: login, token, expiresAt }
    })
  }

  function hasActiveInvitation(login) {
    return !!db.prepare('SELECT login FROM invitations WHERE login = ? AND expires_at > ?').get(login, Date.now())
  }

  function listInvitations() {
    return db.prepare('SELECT login, name, expires_at AS expiresAt FROM invitations ORDER BY expires_at DESC').all()
  }

  function cancelInvitation(actor, email) {
    return transaction(() => isAdmin(actor) && db.prepare('DELETE FROM invitations WHERE login = ?').run(normalize(email)).changes === 1)
  }

  async function acceptInvitation(token, password) {
    if (!validToken(token) || !validPassword(password)) return false
    const hash = digest(token)
    if (!db.prepare('SELECT login FROM invitations WHERE token_hash = ? AND expires_at > ?').get(hash, Date.now())) return false
    const saved = await hashPassword(password)
    return transaction(() => {
      const row = db.prepare('DELETE FROM invitations WHERE token_hash = ? AND expires_at > ? RETURNING login, name').get(hash, Date.now())
      return !!row && db.prepare("INSERT INTO users(login,name,role,password_hash) VALUES (?,?,'researcher',?) ON CONFLICT(login) DO NOTHING").run(row.login, row.name, saved).changes === 1
    })
  }

  function setName(id, value) {
    const name = typeof value === 'string' ? value.trim() : ''
    if (!name || name.length > 120) return null
    const row = db.prepare('UPDATE users SET name = ? WHERE id = ? AND disabled = 0 RETURNING *').get(name, id)
    return row ? publicUser(row) : null
  }

  async function issueEmailChange(id, email, password) {
    const login = normalize(email)
    if (!validEmail(login) || typeof password !== 'string' || password.length > 128) return { code: 400, error: 'Confira o e-mail e a senha atual.' }
    const row = db.prepare('SELECT login,password_hash FROM users WHERE id = ? AND disabled = 0').get(id)
    if (!await matches(password, row?.password_hash) || login === row.login) return { code: 400, error: 'Confira o novo e-mail e a senha atual.' }
    return transaction(() => {
      if (!db.prepare('SELECT id FROM users WHERE id=? AND login=? AND password_hash=? AND disabled=0').get(id, row.login, row.password_hash)) return { code: 409, error: 'Os dados da conta mudaram. Tente novamente.' }
      if (db.prepare('SELECT id FROM users WHERE login = ?').get(login) || hasActiveInvitation(login)) return { code: 409, error: 'Esse e-mail já está em uso ou tem um convite ativo.' }
      const token = randomBytes(32).toString('hex')
      db.prepare('INSERT INTO email_changes VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET login=excluded.login, token_hash=excluded.token_hash, expires_at=excluded.expires_at').run(id, login, digest(token), Date.now() + resetMs)
      return { email: login, token }
    })
  }

  function confirmEmail(token) {
    if (!validToken(token)) return false
    return transaction(() => {
      const row = db.prepare('DELETE FROM email_changes WHERE token_hash = ? AND expires_at > ? RETURNING user_id, login').get(digest(token), Date.now())
      if (!row || db.prepare('SELECT id FROM users WHERE login=?').get(row.login) || hasActiveInvitation(row.login)) return false
      if (!db.prepare('UPDATE users SET login=? WHERE id=? AND disabled=0').run(row.login, row.user_id).changes) return false
      db.prepare('DELETE FROM sessions WHERE user_id=?').run(row.user_id)
      db.prepare('DELETE FROM resets WHERE user_id=?').run(row.user_id)
      db.prepare('DELETE FROM invitations WHERE login=?').run(row.login)
      return true
    })
  }

  return {
    createAdmin: (email, name, password) => createAccount(email, name, 'admin', password),
    createResearcher: (email, name) => createAccount(email, name, 'researcher', newPassword()),
    register: (email, name, password) => createAccount(email, name, 'pending', password),
    invite, listInvitations, cancelInvitation, acceptInvitation, setName, issueEmailChange, confirmEmail,
    login, user, logout, setSources, changePassword, issueReset, resetPassword, listUsers, changeAccess,
    close: () => db.close(),
  }
}
