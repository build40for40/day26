import { londonDate, parseScore } from '@day26/shared'

interface Env {
  DB: D1Database
}

const API = '/day26/api'
const DATE = /^\d{4}-\d{2}-\d{2}$/
const TOP = 50

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export default {
  async fetch(request, env) {
    const url = new URL(request.url)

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

    if (request.method === 'POST' && url.pathname === `${API}/scores`) {
      const parsed = parseScore(await request.json().catch(() => null), londonDate())
      if (!parsed.ok) return json({ error: parsed.error }, 400)
      const { date, playerId, name, totalMs } = parsed.score
      // The first game of the day counts: a second post from the same player changes nothing.
      const result = await env.DB.prepare('INSERT OR IGNORE INTO scores (date, player_id, name, total_ms) VALUES (?, ?, ?, ?)')
        .bind(date, playerId, name, totalMs)
        .run()
      if (result.meta.changes === 0) return json({ error: 'You already have a score for today.' }, 409)
      return json({ ok: true }, 201)
    }

    return new Response('Not found', { status: 404 })
  },
} satisfies ExportedHandler<Env>
