import { ARCHIVE_PRICE_PENCE, gameLabel, generateGame, isArchiveDate, londonDate, parseAnalFriendsScore, parsePubScore, parseScore, workosClientId } from '@day26/shared'
import type { JWTVerifyGetKey } from 'jose'
import { authenticate, workosIssuer, workosKeys } from './auth'
import { stripeClient } from './stripe'

export interface Env {
  DB: D1Database
  /** Set in .dev.vars, because wrangler dev shows the Worker the production hostname. */
  WORKOS_CLIENT_ID?: string
  /** Sells Anal Friends archive games. Until it's set, buying answers 503 and everything else still works. */
  STRIPE_SECRET_KEY?: string
}

const API = '/day26/api'
const DATE = /^\d{4}-\d{2}-\d{2}$/
const TOP = 50

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

/** Tags our Checkout Sessions, so the site's Stripe webhook leaves them alone. */
const APP = 'day26'
const ARCHIVE = 'anal-friends-archive'
const SESSION_ID = /^cs_[A-Za-z0-9_]{1,250}$/

/** `keysFor` and `fetcher` are swapped in tests, so they can sign their own tokens and play Stripe. */
export function createWorker(keysFor: (clientId: string) => JWTVerifyGetKey = workosKeys, fetcher: typeof fetch = (...a) => fetch(...a)) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url)

      if (url.pathname === '/day26/make' || url.pathname === '/day26/make/') {
        // Leave out a fragment so the browser carries the original shared design across.
        const maker = new URL(`https://build40for40.com/day39/${url.search}`)
        maker.searchParams.set('maker', '1')
        return Response.redirect(maker.href, 308)
      }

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

      if (request.method === 'GET' && url.pathname === `${API}/pub/leaderboard`) {
        const date = url.searchParams.get('date') ?? londonDate()
        if (!DATE.test(date)) return json({ error: 'That date could not be read.' }, 400)
        const { results } = await env.DB.prepare(
          'SELECT name, takings_pence AS takingsPence, orders_served AS ordersServed FROM pub_scores WHERE date = ? ORDER BY takings_pence DESC, orders_served DESC, created_at ASC, player_id ASC LIMIT ?',
        ).bind(date, TOP).all()
        return json({ date, scores: results })
      }

      if (request.method === 'GET' && url.pathname === `${API}/anal-friends/leaderboard`) {
        const date = url.searchParams.get('date') ?? londonDate()
        if (!DATE.test(date)) return json({ error: 'That date could not be read.' }, 400)
        const { results } = await env.DB.prepare(
          'SELECT name, bills_right AS billsRight, points, timer_seconds AS timer, total_ms AS totalMs FROM anal_friends_scores WHERE date = ? ORDER BY points DESC, total_ms ASC, created_at ASC, player_id ASC LIMIT ?',
        ).bind(date, TOP).all()
        return json({ date, scores: results })
      }

      // The Anal Friends archive: every past day's game, £1 each, remembered per account.
      if (url.pathname.startsWith(`${API}/anal-friends/archive/`)) {
        const clientId = env.WORKOS_CLIENT_ID || workosClientId(url.hostname)
        const userId = await authenticate(request, keysFor(clientId), workosIssuer(clientId))
        if (!userId) return json({ error: 'Sign in to buy old bills.' }, 401)
        const today = londonDate()
        const owned = async () =>
          (await env.DB.prepare('SELECT date FROM anal_friends_unlocks WHERE player_id = ? ORDER BY date DESC').bind(userId).all<{ date: string }>()).results.map((r) => r.date)

        if (request.method === 'GET' && url.pathname === `${API}/anal-friends/archive/unlocks`) return json({ dates: await owned() })

        if (request.method === 'POST' && url.pathname === `${API}/anal-friends/archive/checkout`) {
          const date = ((await request.json().catch(() => null)) as { date?: unknown } | null)?.date
          if (!isArchiveDate(date, today)) return json({ error: 'That game isn’t in the archive.' }, 400)
          if ((await owned()).includes(date)) return json({ unlocked: true, date })
          if (!env.STRIPE_SECRET_KEY) return json({ error: 'Payments aren’t switched on yet.' }, 503)
          const back = `${url.origin}/day26/anal-friends/`
          try {
            const session = await stripeClient(env.STRIPE_SECRET_KEY, fetcher).createCheckout({
              mode: 'payment',
              client_reference_id: userId,
              metadata: { app: APP, product: ARCHIVE, date },
              line_items: { 0: { quantity: 1, price_data: { currency: 'gbp', unit_amount: ARCHIVE_PRICE_PENCE, product_data: { name: `Anal Friends ${gameLabel(generateGame(date).number)}` } } } },
              success_url: `${back}?play=${date}&paid={CHECKOUT_SESSION_ID}`,
              cancel_url: back,
            })
            if (!session.url) throw new Error('No checkout page')
            return json({ url: session.url })
          } catch {
            return json({ error: 'Couldn’t open the checkout. Try again.' }, 502)
          }
        }

        // Back from Stripe: read the session ourselves, never trust the page that it was paid.
        if (request.method === 'POST' && url.pathname === `${API}/anal-friends/archive/unlocks`) {
          const sessionId = ((await request.json().catch(() => null)) as { sessionId?: unknown } | null)?.sessionId
          if (typeof sessionId !== 'string' || !SESSION_ID.test(sessionId)) return json({ error: 'That payment couldn’t be read.' }, 400)
          if (!env.STRIPE_SECRET_KEY) return json({ error: 'Payments aren’t switched on yet.' }, 503)
          let session
          try {
            session = await stripeClient(env.STRIPE_SECRET_KEY, fetcher).readCheckout(sessionId)
          } catch {
            return json({ error: 'Couldn’t check that payment with Stripe. Try again.' }, 502)
          }
          const date = session.metadata?.date
          const ours = session.metadata?.app === APP && session.metadata?.product === ARCHIVE && session.client_reference_id === userId
          if (!ours || !isArchiveDate(date, today)) return json({ error: 'That payment isn’t for this account.' }, 403)
          if (session.payment_status !== 'paid') return json({ error: 'That payment hasn’t gone through.' }, 402)
          await env.DB.prepare(
            'INSERT OR IGNORE INTO anal_friends_unlocks (player_id, date, session_id, amount_pence, livemode) VALUES (?, ?, ?, ?, ?)',
          ).bind(userId, date, session.id, session.amount_total ?? 0, session.livemode ? 1 : 0).run()
          return json({ date, dates: await owned() })
        }

        return json({ error: 'Not found' }, 404)
      }

      // Posting a score needs a sign-in. The player is the token's user id, never anything the page sends.
      const pub = url.pathname === `${API}/pub/scores`
      const analFriends = url.pathname === `${API}/anal-friends/scores`
      if (request.method === 'POST' && (pub || analFriends || url.pathname === `${API}/scores`)) {
        const clientId = env.WORKOS_CLIENT_ID || workosClientId(url.hostname)
        const userId = await authenticate(request, keysFor(clientId), workosIssuer(clientId))
        if (!userId) return json({ error: 'Sign in to post your score.' }, 401)

        if (analFriends) {
          const score = parseAnalFriendsScore(await request.json().catch(() => null), londonDate())
          if (!score) return json({ error: 'Could not check today’s bills.' }, 400)
          const result = await env.DB.prepare(
            'INSERT OR IGNORE INTO anal_friends_scores (date, player_id, name, bills_right, points, timer_seconds, total_ms) VALUES (?, ?, ?, ?, ?, ?, ?)',
          ).bind(score.date, userId, score.name, score.billsRight, score.points, score.timer, score.totalMs).run()
          if (result.meta.changes === 0) return json({ error: 'You already have a score for today.' }, 409)
          return json({ ok: true, points: score.points }, 201)
        }

        if (pub) {
          const score = parsePubScore(await request.json().catch(() => null), londonDate())
          if (!score) return json({ error: 'Could not verify today’s shift.' }, 400)
          const result = await env.DB.prepare(
            'INSERT OR IGNORE INTO pub_scores (date, player_id, name, takings_pence, orders_served) VALUES (?, ?, ?, ?, ?)',
          ).bind(score.date, userId, score.name, score.takingsPence, score.ordersServed).run()
          if (result.meta.changes === 0) return json({ error: 'You already have a score for today.' }, 409)
          return json({ ok: true }, 201)
        }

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
