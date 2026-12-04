import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createAuth } from '../server/auth.js'
import { catalogDatabase } from '../server/database.js'
import { createStore } from '../server/store.js'

test('a persistência em banco mantém o catálogo multi-bloco e as contas depois de reiniciar', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'radar-sqlite-'))
  const original = process.env.RADAR_STORAGE
  process.env.RADAR_STORAGE = 'sqlite'
  const storage = catalogDatabase(directory)
  if (original === undefined) delete process.env.RADAR_STORAGE
  else process.env.RADAR_STORAGE = original
  const openConnections = []
  t.after(async () => {
    for (const connection of openConnections) connection.close()
    await rm(directory, { recursive: true, force: true })
  })
  const keep = connection => { openConnections.push(connection); return connection }
  const objective = randomBytes(240_000).toString('base64') + ' – conexão'
  const item = { id: '1', code: '1', title: 'Chamada', objective, deadline: '', statusLabel: 'Aberta',
    url: 'https://example.test/chamadas/1', submissionsOpen: true }
  const collector = id => ({ id, name: id, url: 'https://example.test/' + id,
    async collect() { return { items: [item], records: [item.title] } },
  })
  const options = { storage, directory, collectors: ['primeira', 'segunda'].map(collector) }
  const create = now => keep(createStore({ ...options, now: () => new Date(now) }))

  const first = create('2026-12-01')
  await first.sync(['primeira', 'segunda'])
  openConnections.pop().close()
  const second = create('2026-11-30')
  await second.sync('primeira')
  const snapshot = await second.read(['primeira'])
  assert.deepEqual(Object.keys(snapshot.sources), ['primeira'])
  assert.equal(snapshot.sources.primeira.syncedAt, '2026-12-01T00:00:00.000Z')
  assert.equal(snapshot.sources.primeira.items[0].objective, objective)
  assert.deepEqual(Object.keys((await second.read()).sources), ['primeira', 'segunda'])
  const [canonical] = second.opportunities(snapshot, ['primeira']).items
  const unified = second.opportunities(await second.reprocess(), ['primeira', 'segunda']).items
  assert.deepEqual(unified.map(match => match.id), [canonical.id])
  assert.equal(unified[0].origins.length, 2)
  assert.equal((await second.read()).sources.primeira.syncedAt, snapshot.sources.primeira.syncedAt)

  const email = 'admin@example.test'
  const password = 'Senha de teste Radar-9281'
  const accounts = keep(await createAuth(directory, storage))
  await accounts.createAdmin(email, 'Admin de teste', password)
  const { token, user } = await accounts.login(email, password)
  await accounts.setSources(user.id, ['primeira'])
  openConnections.pop().close()
  const restarted = keep(await createAuth(directory, storage))
  assert.deepEqual((await restarted.user(token)).sourceIds, ['primeira'])
})
