import { previousDate } from '@day26/shared'

/** Today's game on this device. localStorage can throw or be empty, so every call is guarded. */
export interface DayState {
  startedAt: number
  finishedAt?: number
  /** One amount per group, per guess, in minor units. */
  guesses: number[][]
  draft: string[]
  done: boolean
  won: boolean
}

export interface Stats {
  played: number
  wins: number
  streak: number
  best: number
  lastWin?: string
}

const dayKey = (date: string) => `day26:anal-friends:${date}`
const statsKey = 'day26:anal-friends:stats'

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
  return read<Stats>(statsKey) ?? { played: 0, wins: 0, streak: 0, best: 0 }
}

/** Records a finished game. A win the day after a win carries the streak on. */
export function recordResult(date: string, won: boolean): Stats {
  const s = loadStats()
  s.played++
  if (won) {
    s.wins++
    s.streak = s.lastWin === previousDate(date) ? s.streak + 1 : 1
    s.best = Math.max(s.best, s.streak)
    s.lastWin = date
  } else s.streak = 0
  write(statsKey, s)
  return s
}

/** The streak as it stands today: it lapses if yesterday wasn't a win. */
export function currentStreak(s: Stats, date: string): number {
  return s.lastWin === date || s.lastWin === previousDate(date) ? s.streak : 0
}
