import { previousDate } from '@day26/shared'

/** Today's game on this device. localStorage can throw or be empty, so every call is guarded. */
export interface DayState {
  /** Set when the player presses Start, which is when the clock starts. */
  startedAt?: number
  finishedAt?: number
  /** What the player typed for each friend, by seat. */
  draft: string[]
  /** The one guess, in minor units, by seat. */
  guess?: number[]
  right?: number
}

export interface Stats {
  played: number
  perfect: number
  streak: number
  best: number
  lastPlayed?: string
}

// v2: one box per friend and one shot. Games saved by the first version are ignored.
const dayKey = (date: string) => `day26:anal-friends:v2:${date}`
const statsKey = 'day26:anal-friends:v2:stats'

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

export const loadDay = (date: string) => read<DayState>(dayKey(date))
export const saveDay = (date: string, state: DayState) => write(dayKey(date), state)

export function loadStats(): Stats {
  return read<Stats>(statsKey) ?? { played: 0, perfect: 0, streak: 0, best: 0 }
}

/** Records a finished game. Playing the day after you last played carries the streak on. */
export function recordResult(date: string, perfect: boolean): Stats {
  const s = loadStats()
  if (s.lastPlayed === date) return s
  s.played++
  if (perfect) s.perfect++
  s.streak = s.lastPlayed === previousDate(date) ? s.streak + 1 : 1
  s.best = Math.max(s.best, s.streak)
  s.lastPlayed = date
  write(statsKey, s)
  return s
}

/** The streak as it stands today: it lapses if you didn't play yesterday or today. */
export function currentStreak(s: Stats, date: string): number {
  return s.lastPlayed === date || s.lastPlayed === previousDate(date) ? s.streak : 0
}
