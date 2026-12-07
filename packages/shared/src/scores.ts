import { ROUNDS } from './flash'

/** A hold under 0.3 seconds a round can't be read, so a lower total is made up. */
export const MIN_HOLD_MS = ROUNDS * 300
/** Ten minutes of holding is a stuck button, not a score. */
export const MAX_HOLD_MS = 10 * 60 * 1000
export const MAX_NAME_LENGTH = 20

export interface ScoreSubmission {
  date: string
  playerId: string
  name: string
  holdMs: number
}

export type ParsedScore = { ok: true; score: ScoreSubmission } | { ok: false; error: string }

const DATE = /^\d{4}-\d{2}-\d{2}$/
const PLAYER_ID = /^[A-Za-z0-9-]{8,64}$/

export function cleanName(name: string): string {
  // eslint-disable-next-line no-control-regex
  return name.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH)
}

/** Checks a posted score. `today` is the London date, because only today's game can be scored. */
export function parseScore(body: unknown, today: string): ParsedScore {
  if (typeof body !== 'object' || body === null) return { ok: false, error: 'That score could not be read.' }
  const { date, playerId, name, holdMs } = body as Record<string, unknown>

  if (typeof date !== 'string' || !DATE.test(date)) return { ok: false, error: 'Missing date.' }
  if (date !== today) return { ok: false, error: "That isn't today's game." }
  if (typeof playerId !== 'string' || !PLAYER_ID.test(playerId)) return { ok: false, error: 'Missing player.' }
  if (typeof name !== 'string' || cleanName(name).length === 0) return { ok: false, error: 'Add a name.' }
  if (typeof holdMs !== 'number' || !Number.isInteger(holdMs)) return { ok: false, error: 'Missing time.' }
  if (holdMs < MIN_HOLD_MS || holdMs > MAX_HOLD_MS) return { ok: false, error: "That time isn't believable." }

  return { ok: true, score: { date, playerId, name: cleanName(name), holdMs } }
}

/** 12345 becomes "12.3s". */
export function formatHold(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`
}
