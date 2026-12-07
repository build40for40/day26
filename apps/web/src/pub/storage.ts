import { previousDate, type PubScoreEvent } from '@day26/shared'

/** Today's pub shift on this device. localStorage can throw or be empty, so every call is guarded. */
export interface PubDayState {
  started: boolean
  done: boolean
  abandoned?: boolean
  recorded?: boolean
  takingsPence: number
  ordersPence: number
  tipsPence: number
  ordersServed: number
  elapsedMs: number
  scoreEvents?: PubScoreEvent[]
  posted?: boolean
}

export interface PubStats {
  played: number
  bestTakingsPence: number
  bestOrdersServed: number
  streak: number
  bestStreak: number
  lastPlayed?: string
}

const dayKey = (date: string) => `day26:pub:${date}`
const statsKey = 'day26:pub:stats'

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Private windows and blocked storage just forget.
  }
}

export const loadPubDay = (date: string): PubDayState | null => read<PubDayState>(dayKey(date))

export const savePubDay = (date: string, state: PubDayState): void => write(dayKey(date), state)

export function loadPubStats(): PubStats {
  return (
    read<PubStats>(statsKey) ?? {
      played: 0,
      bestTakingsPence: 0,
      bestOrdersServed: 0,
      streak: 0,
      bestStreak: 0,
    }
  )
}

/** Records a finished shift. Playing on consecutive days keeps the streak alive. */
export function recordPubResult(
  date: string,
  result: { takingsPence: number; ordersServed: number },
): PubStats {
  const s = loadPubStats()
  if (s.lastPlayed === date) {
    s.bestTakingsPence = Math.max(s.bestTakingsPence, result.takingsPence)
    s.bestOrdersServed = Math.max(s.bestOrdersServed, result.ordersServed)
    write(statsKey, s)
    return s
  }
  s.played += 1
  s.streak = s.lastPlayed === previousDate(date) ? s.streak + 1 : 1
  s.bestStreak = Math.max(s.bestStreak, s.streak)
  s.bestTakingsPence = Math.max(s.bestTakingsPence, result.takingsPence)
  s.bestOrdersServed = Math.max(s.bestOrdersServed, result.ordersServed)
  s.lastPlayed = date
  write(statsKey, s)
  return s
}

/** Current streak as of today: lapses if yesterday was missed. */
export function currentPubStreak(stats: PubStats, date: string): number {
  return stats.lastPlayed === date || stats.lastPlayed === previousDate(date) ? stats.streak : 0
}
