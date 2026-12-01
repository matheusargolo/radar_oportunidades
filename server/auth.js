import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const sessionSeconds = 7 * 86400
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
  return { id: row.id, login: row.login, name: row.name, role: row.role, sourceIds: row.source_ids === null ? null : JSON.parse(row.source_ids), disabled: !!row.disabled }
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
      password_hash TEXT NOT NULL, source_ids TEXT, disabled INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL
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

  async function createAccount(email, fullName, role, password) {
    const login = normalize(email)
    const name = typeof fullName === 'string' ? fullName.trim() : ''
    if (!validEmail(login) || !name || name.length > 120 || !validPassword(password)) {
      return { error: 'Informe um nome e um e-mail válidos.', code: 400 }
    }
    const saved = await hashPassword(password)
    const inserted = role === 'admin'
      ? db.prepare("INSERT INTO users(login, name, role, password_hash) SELECT ?, ?, 'admin', ? WHERE NOT EXISTS (SELECT id FROM users)").run(login, name, saved)
      : db.prepare("INSERT INTO users(login, name, role, password_hash) VALUES (?, ?, 'researcher', ?) ON CONFLICT(login) DO NOTHING").run(login, name, saved)
    if (!inserted.changes) return { error: role === 'admin' ? 'A instalação já possui contas.' : 'Já existe uma conta com esse e-mail.', code: 409 }
    return { login, password }
  }

  function user(token) {
    if (!token) return null
    const row = db.prepare('SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id WHERE token_hash = ? AND expires_at > ? AND users.disabled = 0').get(digest(token), Date.now())
    return row ? publicUser(row) : null
  }

  async function login(identifier, password) {
    if (typeof password !== 'string' || password.length > 128) return null
    const row = db.prepare('SELECT * FROM users WHERE login = ?').get(normalize(identifier))
    if (!await matches(password, row?.password_hash) || row.disabled) return null
    const now = Date.now()
    const token = randomBytes(32).toString('hex')
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now)
    const session = db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) SELECT ?, id, ? FROM users WHERE id = ? AND disabled = 0 AND password_hash = ?').run(digest(token), now + sessionSeconds * 1000, row.id, row.password_hash)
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
      return true
    })
  }

  function issueReset(email) {
    const row = db.prepare('SELECT id, login FROM users WHERE login = ? AND disabled = 0').get(normalize(email))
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
      return true
    })
  }

  function listUsers() {
    return db.prepare('SELECT id, login, name, role, disabled, source_ids FROM users ORDER BY name, login').all().map(publicUser)
  }

  function changeAccess(actor, id, action) {
    if (!Number.isSafeInteger(id) || id === actor || !['promote', 'demote', 'disable', 'enable'].includes(action)) return false
    return transaction(() => {
      if (!db.prepare("SELECT id FROM users WHERE id = ? AND role = 'admin' AND disabled = 0").get(actor)) return false
      const setting = action === 'promote' ? "role = 'admin'" : action === 'demote' ? "role = 'researcher'" : action === 'disable' ? 'disabled = 1' : 'disabled = 0'
      if (!db.prepare('UPDATE users SET ' + setting + ' WHERE id = ?').run(id).changes) return false
      if (action === 'disable') {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id)
        db.prepare('DELETE FROM resets WHERE user_id = ?').run(id)
      }
      return true
    })
  }

  return {
    createAdmin: (email, name, password) => createAccount(email, name, 'admin', password),
    createResearcher: (email, name) => createAccount(email, name, 'researcher', newPassword()),
    login, user, logout, setSources, changePassword, issueReset, resetPassword, listUsers, changeAccess,
    close: () => db.close(),
  }
}
