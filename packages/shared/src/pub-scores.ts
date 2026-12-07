import { PubGame } from './pub'
import { cleanName } from './scores'

/** A frame elapsed in milliseconds, or a customer ID and the answer submitted. */
export type PubScoreEvent = number | [customerId: number, pence: number]
export const MAX_PUB_SCORE_EVENTS = 60_000

export interface PubScoreSubmission {
  date: string
  name: string
  events: PubScoreEvent[]
}

export function parsePubScore(body: unknown, today: string) {
  if (typeof body !== 'object' || body === null) return null
  const { date, name, events } = body as Record<string, unknown>
  if (date !== today || typeof name !== 'string' || !cleanName(name)) return null
  if (!Array.isArray(events) || events.length === 0 || events.length > MAX_PUB_SCORE_EVENTS) return null

  const game = new PubGame(today)
  game.start()
  for (const event of events) {
    if (game.status !== 'playing') return null
    if (typeof event === 'number' && event > 0 && event <= 100) {
      game.tick(event)
    } else if (Array.isArray(event) && event.length === 2) {
      const [id, pence] = event
      if (!Number.isSafeInteger(id) || !Number.isSafeInteger(pence) || pence < 0 || !game.select(id)) return null
      game.serve(pence)
    } else {
      return null
    }
  }
  if (game.status !== 'gameover') return null
  return { date: today, name: cleanName(name), takingsPence: game.takingsPence, ordersServed: game.ordersServed }
}
