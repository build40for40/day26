import { previousDate, TIMERS, type RoundResult } from '@day26/shared'

/** Today's game on this device. localStorage can throw or be empty, so every call is guarded. */
export interface DayState {
  /** One per bill answered, in order. */
  results: RoundResult[]
  /** When the current bill's 30 seconds started. Unset between bills. */
  roundStartedAt?: number
  /** Showing how the last bill went, before moving on. */
  reviewing: boolean
  /** Seconds a bill on the timer, 0 for none. Chosen before the first bill. */
  timer?: number
  /** Before there were timer lengths: true meant 30 seconds. */
  timed?: boolean
  /** On the leaderboard, so the score screen stops offering to post it. */
  posted?: boolean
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

/** The timer buttons remember your last choice for the next day. It used to be on or off, and on was 30 seconds. */
export function loadTimerChoice(): number {
  const v = read<number | boolean>(timerKey)
  const seconds = v === true ? 30 : typeof v === 'number' ? v : 0
  // No timer and 45 seconds are gone, so those (and first-timers) start on 30, the one Ben recommends.
  return TIMERS.some((t) => t.seconds === seconds) ? seconds : 30
}
export const saveTimerChoice = (seconds: number) => write(timerKey, seconds)

/** The day's timer, reading games saved when it was just on or off. */
export const dayTimer = (s: DayState) => s.timer ?? (s.timed ? 30 : 0)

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

const unlocksKey = 'day26:anal-friends:archive-unlocks'

/** Archive games paid for, remembered on this device. Signing in brings back ones bought elsewhere. */
export const loadUnlocks = (): string[] => read<string[]>(unlocksKey) ?? []
export function addUnlocks(dates: readonly string[]): string[] {
  const all = [...new Set([...loadUnlocks(), ...dates])].sort().reverse()
  write(unlocksKey, all)
  return all
}
