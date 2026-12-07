// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { URL as NodeURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { exportJWK, generateKeyPair, SignJWT, createLocalJWKSet, type JWTVerifyGetKey } from 'jose'
import { beforeAll, describe, expect, it } from 'vitest'
import { archiveDates, buildFlashGame, generateGame, londonDate, PubGame, pubOrderTotal, workosClientId, type PubScoreEvent } from '@day26/shared'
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
let keys: JWTVerifyGetKey

beforeAll(async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256')
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), alg: 'RS256' }] })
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
    const { db, rows } = fakeDb()
    const env = { DB: db }
    const token = await tokenFor('user_01')
    expect((await post(env, score({ totalMs: 9000 }), token)).status).toBe(201)
    expect((await post(env, score({ totalMs: 5000 }), token)).status).toBe(409)
    expect(rows).toHaveLength(1)
    expect(rows[0]?.totalMs).toBe(9000)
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
    expect((await call(env, '/day26/api/pub/leaderboard?date=soon')).status).toBe(400)
    expect((await call(env, '/day26/api/anal-friends/leaderboard?date=soon')).status).toBe(400)
  })
})

it('posts a verified Pub shift once per signed-in player and ranks daily takings', async () => {
  const sqlite = new DatabaseSync(':memory:')
  try {
    sqlite.exec(readFileSync(new NodeURL('../migrations/0003_pub_scores.sql', import.meta.url), 'utf8'))
    const env = { DB: {
      prepare(sql: string) {
        const statement = sqlite.prepare(sql)
        return { bind: (...args: (string | number)[]) => ({
          run: async () => ({ meta: statement.run(...args) }),
          all: async () => ({ results: statement.all(...args) }),
        }) }
      },
    } as unknown as D1Database }

    const date = londonDate()
    function play(serve: boolean) {
      const game = new PubGame(date)
      const events: PubScoreEvent[] = []
      game.start()
      if (serve) {
        const order = game.selectedOrder!
        const answer = pubOrderTotal(order.order)
        events.push([order.id, answer])
        game.serve(answer)
      }
      while (game.status === 'playing') {
        events.push(100)
        game.tick(100)
      }
      return events
    }
    const postPub = (name: string, events: PubScoreEvent[], token?: string) =>
      call(env, '/day26/api/pub/scores', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: JSON.stringify({ date, name, events, takingsPence: 9999999 }),
      })

    const token = await tokenFor('user_pub_01')
    expect((await postPub('No account', play(true))).status).toBe(401)
    expect((await postPub('Invalid', [50], token)).status).toBe(400)
    expect((await postPub('First', play(true), token)).status).toBe(201)
    expect((await postPub('Duplicate', play(true), token)).status).toBe(409)
    expect((await postPub('Second', play(false), await tokenFor('user_pub_02'))).status).toBe(201)
    const leaderboard = await (await call(env, '/day26/api/pub/leaderboard')).json() as {
      scores: { name: string; takingsPence: number; ordersServed: number }[]
    }
    expect(leaderboard.scores.map((row) => [row.name, row.ordersServed])).toEqual([['First', 1], ['Second', 0]])
    expect(leaderboard.scores[0]?.takingsPence).toBeGreaterThan(0)
    expect(leaderboard.scores[0]?.takingsPence).toBeLessThan(9999999)
  } finally {
    sqlite.close()
  }
})

it('scores an Anal Friends game on the Worker, once per signed-in player, most points first', async () => {
  const sqlite = new DatabaseSync(':memory:')
  try {
    sqlite.exec(readFileSync(new NodeURL('../migrations/0004_anal_friends_scores.sql', import.meta.url), 'utf8'))
    const env = { DB: {
      prepare(sql: string) {
        const statement = sqlite.prepare(sql)
        return { bind: (...args: (string | number)[]) => ({
          run: async () => ({ meta: statement.run(...args) }),
          all: async () => ({ results: statement.all(...args) }),
        }) }
      },
    } as unknown as D1Database }

    const date = londonDate()
    const bills = generateGame(date).rounds
    // Right on the first `right` bills, wrong on the rest, each taking `seconds`.
    const results = (right: number, seconds: number) => bills.map((b, i) => ({ answer: i < right ? b.answer : b.answer + 1, seconds }))
    const postGame = (body: unknown, token?: string) =>
      call(env, '/day26/api/anal-friends/scores', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: JSON.stringify(body),
      })

    const ana = await tokenFor('user_af_01')
    expect((await postGame({ date, name: 'Nobody', timer: 30, results: results(5, 10) })).status).toBe(401)
    expect((await postGame({ date, name: 'Cheat', timer: 30, results: results(5, 99) }, ana)).status).toBe(400)
    expect((await postGame({ date, name: 'Bot', timer: 30, results: results(5, 0.2) }, ana)).status).toBe(400)
    expect((await postGame({ date, name: 'Old', timer: 45, results: results(5, 10) }, ana)).status).toBe(400)
    expect((await postGame({ date: '2020-01-01', name: 'Past', timer: 30, results: results(5, 10) }, ana)).status).toBe(400)
    // The page claiming points changes nothing: the Worker marks the answers itself.
    expect((await postGame({ date, name: 'Ana', timer: 30, results: results(4, 12), points: 99999 }, ana)).status).toBe(201)
    expect((await postGame({ date, name: 'Again', timer: 30, results: results(5, 1) }, ana)).status).toBe(409)
    expect((await postGame({ date, name: 'Ben', timer: 15, results: results(3, 8) }, await tokenFor('user_af_02'))).status).toBe(201)
    expect((await postGame({ date, name: 'Cal', timer: 60, results: results(5, 40) }, await tokenFor('user_af_03'))).status).toBe(201)

    const board = await (await call(env, '/day26/api/anal-friends/leaderboard')).json() as {
      scores: { name: string; billsRight: number; points: number; timer: number; totalMs: number }[]
    }
    // 3 right on 15s (900) beats 4 right on 30s (800) beats 5 right on 60s (625).
    expect(board.scores.map((r) => [r.name, r.billsRight, r.points, r.timer])).toEqual([
      ['Ben', 3, 900, 15],
      ['Ana', 4, 800, 30],
      ['Cal', 5, 625, 60],
    ])
    expect(board.scores[0]?.totalMs).toBe(40000)
  } finally {
    sqlite.close()
  }
})

it('sells archive games through Stripe and only unlocks paid sessions for the buyer', async () => {
  const sqlite = new DatabaseSync(':memory:')
  try {
    sqlite.exec(readFileSync(new NodeURL('../migrations/0005_anal_friends_unlocks.sql', import.meta.url), 'utf8'))
    const DB = {
      prepare(sql: string) {
        const statement = sqlite.prepare(sql)
        return { bind: (...args: (string | number)[]) => ({
          run: async () => ({ meta: statement.run(...args) }),
          all: async () => ({ results: statement.all(...args) }),
        }) }
      },
    } as unknown as D1Database

    // A pretend Stripe: creating a session stores it, and tests mark it paid.
    const sessions = new Map<string, Record<string, unknown>>()
    const stripe: typeof fetch = async (input, init) => {
      const path = String(input).replace('https://api.stripe.com/v1/', '')
      if (init?.method === 'POST') {
        const f = new URLSearchParams(String(init.body))
        const id = `cs_test_${sessions.size + 1}`
        sessions.set(id, {
          id,
          url: `https://checkout.stripe.com/${id}`,
          payment_status: 'unpaid',
          client_reference_id: f.get('client_reference_id'),
          metadata: { app: f.get('metadata[app]'), product: f.get('metadata[product]'), date: f.get('metadata[date]') },
          amount_total: Number(f.get('line_items[0][price_data][unit_amount]')),
          livemode: false,
          success_url: f.get('success_url'),
        })
        return Response.json(sessions.get(id))
      }
      const session = sessions.get(decodeURIComponent(path.split('/').pop()!))
      return session ? Response.json(session) : new Response('{}', { status: 404 })
    }
    const shop = createWorker(() => keys, stripe)
    const env = { DB, STRIPE_SECRET_KEY: 'sk_test_fake' }
    const send = (path: string, token: string, body?: unknown, e: Env = env) =>
      shop.fetch(new Request(`https://build40for40.com/day26/api/anal-friends/archive/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { Authorization: `Bearer ${token}` },
        body: body ? JSON.stringify(body) : undefined,
      }) as never, e)

    const date = archiveDates(londonDate())[0]!
    const ana = await tokenFor('user_buy_01')
    const ben = await tokenFor('user_buy_02')
    expect((await send('unlocks', 'nope')).status).toBe(401)
    expect((await send('checkout', ana, { date: londonDate() })).status).toBe(400)
    expect((await send('checkout', ana, { date }, { DB })).status).toBe(503)

    const checkout = await send('checkout', ana, { date })
    expect(checkout.status).toBe(200)
    expect(((await checkout.json()) as { url: string }).url).toBe('https://checkout.stripe.com/cs_test_1')
    const made = sessions.get('cs_test_1')!
    expect(made.metadata).toEqual({ app: 'day26', product: 'anal-friends-archive', date })
    expect(made.amount_total).toBe(100)
    expect(made.success_url).toContain(`?play=${date}&paid={CHECKOUT_SESSION_ID}`)

    // Not paid yet, or someone else's session: nothing unlocks.
    expect((await send('unlocks', ana, { sessionId: 'cs_test_1' })).status).toBe(402)
    made.payment_status = 'paid'
    expect((await send('unlocks', ben, { sessionId: 'cs_test_1' })).status).toBe(403)
    expect((await send('unlocks', ana, { sessionId: 'not a session' })).status).toBe(400)

    const unlocked = await send('unlocks', ana, { sessionId: 'cs_test_1' })
    expect(unlocked.status).toBe(200)
    expect(((await unlocked.json()) as { dates: string[] }).dates).toEqual([date])
    // Coming back twice is fine, and buying again says it's already yours.
    expect((await send('unlocks', ana, { sessionId: 'cs_test_1' })).status).toBe(200)
    expect(await (await send('checkout', ana, { date })).json()).toEqual({ unlocked: true, date })
    expect(await (await send('unlocks', ben)).json()).toEqual({ dates: [] })
  } finally {
    sqlite.close()
  }
})
