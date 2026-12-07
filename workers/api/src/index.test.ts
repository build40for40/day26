// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { londonDate } from '@day26/shared'
import worker from './index'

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
  return db as unknown as D1Database
}

const call = (env: { DB: D1Database }, path: string, init?: RequestInit) =>
  worker.fetch(new Request(`https://build40for40.com${path}`, init) as never, env)

const post = (env: { DB: D1Database }, body: unknown) =>
  call(env, '/day26/api/scores', { method: 'POST', body: JSON.stringify(body) })

const score = (over: Record<string, unknown> = {}) => ({ date: londonDate(), playerId: 'player-0001', name: 'Sam', totalMs: 9000, ...over })

describe('leaderboard API', () => {
  it('saves a score and lists fastest first', async () => {
    const env = { DB: fakeDb() }
    expect((await post(env, score({ playerId: 'player-0001', name: 'Slow', totalMs: 20000 }))).status).toBe(201)
    expect((await post(env, score({ playerId: 'player-0002', name: 'Quick', totalMs: 8000 }))).status).toBe(201)
    const body = (await (await call(env, '/day26/api/leaderboard')).json()) as { scores: { name: string }[] }
    expect(body.scores.map((s) => s.name)).toEqual(['Quick', 'Slow'])
  })

  it("keeps a player's first game of the day", async () => {
    const env = { DB: fakeDb() }
    expect((await post(env, score())).status).toBe(201)
    expect((await post(env, score({ totalMs: 5000 }))).status).toBe(409)
  })

  it('rejects made up times and other days', async () => {
    const env = { DB: fakeDb() }
    expect((await post(env, score({ totalMs: 10 }))).status).toBe(400)
    expect((await post(env, score({ date: '2020-01-01' }))).status).toBe(400)
  })

  it('answers 404 elsewhere and 400 for a bad date', async () => {
    const env = { DB: fakeDb() }
    expect((await call(env, '/day26/api/nope')).status).toBe(404)
    expect((await call(env, '/day26/api/leaderboard?date=soon')).status).toBe(400)
  })
})
