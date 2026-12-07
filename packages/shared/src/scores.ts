import { buildFlashGame, ROUNDS } from './flash'

/** A round can't be looked at, worked out and typed in under 0.8 seconds, so a lower total is made up. */
export const MIN_TOTAL_MS = ROUNDS * 800
/** Ten minutes is a stuck button or an abandoned game, not a score. */
export const MAX_TOTAL_MS = 10 * 60 * 1000
export const MAX_NAME_LENGTH = 20

export interface ScoreSubmission {
  date: string
  name: string
  totalMs: number
  /** The answer typed for each round. Only five out of five right can be posted. */
  answers: number[]
}

export type ParsedScore = { ok: true; score: ScoreSubmission } | { ok: false; error: string }

const DATE = /^\d{4}-\d{2}-\d{2}$/

export function cleanName(name: string): string {
  // eslint-disable-next-line no-control-regex
  return name.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH)
}

/** Checks a posted score. `today` is the London date, because only today's game can be scored. */
export function parseScore(body: unknown, today: string): ParsedScore {
  if (typeof body !== 'object' || body === null) return { ok: false, error: 'That score could not be read.' }
  const { date, name, totalMs, answers } = body as Record<string, unknown>

  if (typeof date !== 'string' || !DATE.test(date)) return { ok: false, error: 'Missing date.' }
  if (date !== today) return { ok: false, error: "That isn't today's game." }
  if (typeof name !== 'string' || cleanName(name).length === 0) return { ok: false, error: 'Add a name.' }
  if (typeof totalMs !== 'number' || !Number.isInteger(totalMs)) return { ok: false, error: 'Missing time.' }
  if (totalMs < MIN_TOTAL_MS || totalMs > MAX_TOTAL_MS) return { ok: false, error: "That time isn't believable." }

  if (!Array.isArray(answers) || answers.length !== ROUNDS || !answers.every((a) => Number.isInteger(a))) {
    return { ok: false, error: 'Missing answers.' }
  }
  // The day's game is the same for everyone, so it can be rebuilt here and the answers checked.
  const game = buildFlashGame(date)
  if (!game.every((round, i) => round.answer === answers[i])) {
    return { ok: false, error: 'Only five out of five goes on the leaderboard.' }
  }

  return { ok: true, score: { date, name: cleanName(name), totalMs, answers: answers as number[] } }
}

/** 12345 becomes "12.3s". */
export function formatTime(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`
}
