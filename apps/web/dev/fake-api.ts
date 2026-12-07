import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

// The config is loaded by Node itself, so this file can't import the TypeScript source of @day26/shared.
const londonDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date())
const DATE = /^\d{4}-\d{2}-\d{2}$/

/** `pnpm fake`: answers the leaderboard API from memory, so the page clicks through with no Worker or database. */
export function fakeApi(): Plugin {
  const scores: { date: string; playerId: string; name: string; totalMs: number }[] = [
    { date: londonDate(), playerId: 'fake-0001', name: 'Priya', totalMs: 14200 },
    { date: londonDate(), playerId: 'fake-0002', name: 'Ben', totalMs: 18900 },
  ]
  const pubScores: { date: string; playerId: string; name: string; takingsPence: number; ordersServed: number }[] = [
    { date: londonDate(), playerId: 'fake-0001', name: 'Priya', takingsPence: 14850, ordersServed: 11 },
    { date: londonDate(), playerId: 'fake-0002', name: 'Ben', takingsPence: 9600, ordersServed: 7 },
  ]
  const analFriendsScores: { date: string; playerId: string; name: string; billsRight: number; points: number; timer: number; totalMs: number }[] = [
    { date: londonDate(), playerId: 'fake-0001', name: 'Priya', billsRight: 4, points: 800, timer: 30, totalMs: 71000 },
    { date: londonDate(), playerId: 'fake-0002', name: 'Ben', billsRight: 3, points: 900, timer: 15, totalMs: 52000 },
  ]
  const archiveUnlocks = new Set<string>()
  return {
    name: 'day26-fake-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/day26/api', (req, res) => {
        const send = (status: number, body: unknown) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(body))
        }
        const url = new URL(req.url ?? '/', 'http://localhost')
        if (req.method === 'GET' && url.pathname === '/pub/leaderboard') {
          const date = url.searchParams.get('date') ?? londonDate()
          if (!DATE.test(date)) return send(400, { error: 'That date could not be read.' })
          const rows = pubScores
            .filter((score) => score.date === date)
            .sort((a, b) => b.takingsPence - a.takingsPence || b.ordersServed - a.ordersServed)
            .map(({ name, takingsPence, ordersServed }) => ({ name, takingsPence, ordersServed }))
          return send(200, { date, scores: rows })
        }
        if (req.method === 'POST' && url.pathname === '/pub/scores') {
          if (req.headers.authorization !== 'Bearer fake-token') return send(401, { error: 'Sign in to post your score.' })
          let raw = ''
          req.on('data', (chunk) => (raw += chunk))
          req.on('end', async () => {
            try {
              const modulePath = fileURLToPath(new URL('../../../packages/shared/src/pub-scores.ts', import.meta.url))
              const { parsePubScore } = await server.ssrLoadModule(modulePath)
              const score = parsePubScore(JSON.parse(raw || 'null'), londonDate())
              if (!score) return send(400, { error: 'Could not verify today’s shift.' })
              if (pubScores.some((row) => row.date === score.date && row.playerId === 'user_local')) {
                return send(409, { error: 'You already have a score for today.' })
              }
              pubScores.push({ ...score, playerId: 'user_local' })
              return send(201, { ok: true })
            } catch {
              return send(400, { error: 'Could not verify today’s shift.' })
            }
          })
          return
        }
        // The archive: checkout skips Stripe and comes straight back as paid.
        if (url.pathname.startsWith('/anal-friends/archive/')) {
          if (req.headers.authorization !== 'Bearer fake-token') return send(401, { error: 'Sign in to buy old bills.' })
          if (req.method === 'GET' && url.pathname === '/anal-friends/archive/unlocks') return send(200, { dates: [...archiveUnlocks] })
          let raw = ''
          req.on('data', (chunk) => (raw += chunk))
          req.on('end', () => {
            const body = JSON.parse(raw || '{}') as { date?: string; sessionId?: string }
            if (url.pathname === '/anal-friends/archive/checkout' && body.date && body.date < londonDate()) {
              return send(200, { url: `/day26/anal-friends/?play=${body.date}&paid=cs_fake_${body.date.replaceAll('-', '_')}` })
            }
            const date = body.sessionId?.match(/^cs_fake_(\d{4})_(\d{2})_(\d{2})$/)?.slice(1).join('-')
            if (url.pathname === '/anal-friends/archive/unlocks' && date) {
              archiveUnlocks.add(date)
              return send(200, { date, dates: [...archiveUnlocks] })
            }
            return send(400, { error: 'That game isn’t in the archive.' })
          })
          return
        }
        if (req.method === 'GET' && url.pathname === '/anal-friends/leaderboard') {
          const date = url.searchParams.get('date') ?? londonDate()
          if (!DATE.test(date)) return send(400, { error: 'That date could not be read.' })
          const rows = analFriendsScores
            .filter((row) => row.date === date)
            .sort((a, b) => b.points - a.points || a.totalMs - b.totalMs)
            .map(({ name, billsRight, points, timer, totalMs }) => ({ name, billsRight, points, timer, totalMs }))
          return send(200, { date, scores: rows })
        }
        if (req.method === 'POST' && url.pathname === '/anal-friends/scores') {
          if (req.headers.authorization !== 'Bearer fake-token') return send(401, { error: 'Sign in to post your score.' })
          let raw = ''
          req.on('data', (chunk) => (raw += chunk))
          req.on('end', async () => {
            try {
              const modulePath = fileURLToPath(new URL('../../../packages/shared/src/analFriends.ts', import.meta.url))
              const { parseAnalFriendsScore } = await server.ssrLoadModule(modulePath)
              const score = parseAnalFriendsScore(JSON.parse(raw || 'null'), londonDate())
              if (!score) return send(400, { error: 'Could not check today’s bills.' })
              if (analFriendsScores.some((row) => row.date === score.date && row.playerId === 'user_local')) {
                return send(409, { error: 'You already have a score for today.' })
              }
              analFriendsScores.push({ ...score, playerId: 'user_local' })
              return send(201, { ok: true, points: score.points })
            } catch {
              return send(400, { error: 'Could not check today’s bills.' })
            }
          })
          return
        }
        if (req.method === 'GET' && url.pathname === '/leaderboard') {
          const date = url.searchParams.get('date') ?? londonDate()
          if (!DATE.test(date)) return send(400, { error: 'That date could not be read.' })
          const rows = scores.filter((s) => s.date === date).sort((a, b) => a.totalMs - b.totalMs)
          return send(200, { date, scores: rows.map(({ name, totalMs }) => ({ name, totalMs })) })
        }
        if (req.method === 'POST' && url.pathname === '/scores') {
          if (req.headers.authorization !== 'Bearer fake-token') return send(401, { error: 'Sign in to post your score.' })
          let raw = ''
          req.on('data', (chunk) => (raw += chunk))
          req.on('end', async () => {
            try {
              const modulePath = fileURLToPath(new URL('../../../packages/shared/src/scores.ts', import.meta.url))
              const { parseScore } = await server.ssrLoadModule(modulePath)
              const parsed = parseScore(JSON.parse(raw || 'null'), londonDate())
              if (!parsed.ok) return send(400, { error: parsed.error })
              const { date, name, totalMs } = parsed.score
              if (scores.some((s) => s.date === date && s.playerId === 'user_local')) {
                return send(409, { error: 'You already have a score for today.' })
              }
              scores.push({ date, playerId: 'user_local', name, totalMs })
              return send(201, { ok: true })
            } catch {
              return send(400, { error: 'That score could not be read.' })
            }
          })
          return
        }
        send(404, { error: 'Not found' })
      })
    },
  }
}
