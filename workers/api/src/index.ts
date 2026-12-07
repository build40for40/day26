import { londonDate, parseScore, workosClientId } from '@day26/shared'
import type { JWTVerifyGetKey } from 'jose'
import { authenticate, workosIssuer, workosKeys } from './auth'

export interface Env {
  DB: D1Database
  /** Set in .dev.vars, because wrangler dev shows the Worker the production hostname. */
  WORKOS_CLIENT_ID?: string
}

const API = '/day26/api'
const DATE = /^\d{4}-\d{2}-\d{2}$/
const TOP = 50

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

/** `keysFor` is swapped in tests, so they can sign their own tokens. */
export function createWorker(keysFor: (clientId: string) => JWTVerifyGetKey = workosKeys) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url)

      // Anyone can read the leaderboard.
      if (request.method === 'GET' && url.pathname === `${API}/leaderboard`) {
        const date = url.searchParams.get('date') ?? londonDate()
        if (!DATE.test(date)) return json({ error: 'That date could not be read.' }, 400)
        const { results } = await env.DB.prepare(
          'SELECT name, total_ms AS totalMs FROM scores WHERE date = ? ORDER BY total_ms ASC, created_at ASC LIMIT ?',
        )
          .bind(date, TOP)
          .all<{ name: string; totalMs: number }>()
        return json({ date, scores: results })
      }

      // Posting a score needs a sign-in. The player is the token's user id, never anything the page sends.
      if (request.method === 'POST' && url.pathname === `${API}/scores`) {
        const clientId = env.WORKOS_CLIENT_ID || workosClientId(url.hostname)
        const userId = await authenticate(request, keysFor(clientId), workosIssuer(clientId))
        if (!userId) return json({ error: 'Sign in to post your score.' }, 401)

        const parsed = parseScore(await request.json().catch(() => null), londonDate())
        if (!parsed.ok) return json({ error: parsed.error }, 400)
        const { date, name, totalMs } = parsed.score
        // The first game of the day counts: a second post from the same player changes nothing.
        const result = await env.DB.prepare('INSERT OR IGNORE INTO scores (date, player_id, name, total_ms) VALUES (?, ?, ?, ?)')
          .bind(date, userId, name, totalMs)
          .run()
        if (result.meta.changes === 0) return json({ error: 'You already have a score for today.' }, 409)
        return json({ ok: true }, 201)
      }

      return new Response('Not found', { status: 404 })
    },
  } satisfies ExportedHandler<Env>
}

export default createWorker()
