import { previousDate, type RoundResult } from '@day26/shared'

/** Today's game on this device. localStorage can throw or be empty, so every call is guarded. */
export interface DayState {
  /** One per bill answered, in order. */
  results: RoundResult[]
  /** When the current bill's 30 seconds started. Unset between bills. */
  roundStartedAt?: number
  /** Showing how the last bill went, before moving on. */
  reviewing: boolean
  /** Playing against the 30 second clock, for 50% more points. Chosen before the first bill. */
  timed?: boolean
}

export interface Stats {
  played: number
  perfect: number
  streak: number
  best: number
  lastPlayed?: string
}

// v6: the original bills, an optional timer and the 25 regulars. Games saved by earlier versions are ignored, but the stats carry on.
const dayKey = (date: string) => `day26:anal-friends:v6:${date}`
const statsKey = 'day26:anal-friends:v3:stats'
const timerKey = 'day26:anal-friends:timer'
const variantKey = (date: string) => `day26:anal-friends:test-variant:${date}`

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

/** The timer switch remembers your last choice for the next day. */
export const loadTimerChoice = () => read<boolean>(timerKey) ?? false
export const saveTimerChoice = (on: boolean) => write(timerKey, on)

/** Set by the hidden reset, so testers get a different game from everyone else today. Empty means today's real game. */
export const loadVariant = (date: string) => read<string>(variantKey(date)) ?? ''

/** The hidden reset: forgets today's go and picks a new game for this device. Stats are left alone. */
export function resetForTesting(date: string): void {
  write(variantKey(date), Math.random().toString(36).slice(2, 8))
  try {
    localStorage.removeItem(dayKey(date))
  } catch {
    // Nothing saved to forget.
  }
}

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
