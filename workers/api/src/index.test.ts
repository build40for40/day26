// @vitest-environment node
import { exportJWK, generateKeyPair, SignJWT, createLocalJWKSet } from 'jose'
import { beforeAll, describe, expect, it } from 'vitest'
import { buildFlashGame, londonDate, workosClientId } from '@day26/shared'
import { workosIssuer } from './auth'
import { createWorker, type Env } from './index'

type Row = { date: string; playerId: string; name: string; totalMs: number }

/** Just enough of D1 for the two queries the Worker makes. */
function fakeDb() {
  const rows: Row[] = []
  const db = {
    prepare(sql: string) {
      return {
        bind(...args: unknown[]) {
          return {
            async run() {
              const [date, playerId, name, totalMs] = args as [string, string, string, number]
              if (rows.some((r) => r.date === date && r.playerId === playerId)) return { meta: { changes: 0 } }
              rows.push({ date, playerId, name, totalMs })
              return { meta: { changes: 1 } }
            },
            async all() {
              const [date] = args as [string]
              expect(sql).toContain('ORDER BY total_ms ASC')
              const results = rows.filter((r) => r.date === date).sort((a, b) => a.totalMs - b.totalMs).map(({ name, totalMs }) => ({ name, totalMs }))
              return { results }
            },
          }
        },
      }
    },
  }
  return { db: db as unknown as D1Database, rows }
}

const clientId = workosClientId('build40for40.com')
let worker: ReturnType<typeof createWorker>
let tokenFor: (userId: string, issuer?: string) => Promise<string>

beforeAll(async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256')
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), alg: 'RS256' }] })
  worker = createWorker(() => keys)
  tokenFor = (userId, issuer = workosIssuer(clientId)) =>
    new SignJWT({}).setProtectedHeader({ alg: 'RS256' }).setSubject(userId).setIssuer(issuer).setExpirationTime('5m').sign(privateKey)
})

const call = (env: Env, path: string, init?: RequestInit) =>
  worker.fetch(new Request(`https://build40for40.com${path}`, init) as never, env)

const post = (env: Env, body: unknown, token?: string) =>
  call(env, '/day26/api/scores', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })

const score = (over: Record<string, unknown> = {}) => ({
  date: londonDate(),
  name: 'Sam',
  totalMs: 9000,
  answers: buildFlashGame(londonDate()).map((r) => r.answer),
  ...over,
})

describe('leaderboard API', () => {
  it('lets anyone read the leaderboard, fastest first', async () => {
    const { db } = fakeDb()
    const env = { DB: db }
    expect((await post(env, score({ name: 'Slow', totalMs: 20000 }), await tokenFor('user_01'))).status).toBe(201)
    expect((await post(env, score({ name: 'Quick', totalMs: 8000 }), await tokenFor('user_02'))).status).toBe(201)
    const body = (await (await call(env, '/day26/api/leaderboard')).json()) as { scores: { name: string }[] }
    expect(body.scores.map((s) => s.name)).toEqual(['Quick', 'Slow'])
  })

  it('needs a sign-in to post a score', async () => {
    const { db, rows } = fakeDb()
    const env = { DB: db }
    expect((await post(env, score())).status).toBe(401)
    expect((await post(env, score(), 'not-a-token')).status).toBe(401)
    expect((await post(env, score(), await tokenFor('user_01', 'https://evil.example'))).status).toBe(401)
    expect(rows).toHaveLength(0)
  })

  it('saves the score under the signed-in user, whatever the page sends', async () => {
    const { db, rows } = fakeDb()
    await post({ DB: db }, score({ playerId: 'someone-else' }), await tokenFor('user_01'))
    expect(rows[0]?.playerId).toBe('user_01')
  })

  it("keeps a player's first game of the day", async () => {
    const { db } = fakeDb()
    const env = { DB: db }
    const token = await tokenFor('user_01')
    expect((await post(env, score(), token)).status).toBe(201)
    expect((await post(env, score({ totalMs: 5000 }), token)).status).toBe(409)
  })

  it('rejects made up times and other days', async () => {
    const { db } = fakeDb()
    const env = { DB: db }
    const token = await tokenFor('user_01')
    expect((await post(env, score({ totalMs: 10 }), token)).status).toBe(400)
    expect((await post(env, score({ date: '2020-01-01' }), token)).status).toBe(400)
    expect((await post(env, score({ answers: [1, 2, 3, 4, 5] }), token)).status).toBe(400)
  })

  it('answers 404 elsewhere and 400 for a bad date', async () => {
    const { db } = fakeDb()
    const env = { DB: db }
    expect((await call(env, '/day26/api/nope')).status).toBe(404)
    expect((await call(env, '/day26/api/leaderboard?date=soon')).status).toBe(400)
  })
})
