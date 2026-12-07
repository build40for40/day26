import type { Face } from '@day26/shared'

/** What this device remembers about today's dinner. localStorage can throw, so every call is guarded. */
export interface DaySave {
  stage: 'intro' | 'play' | 'done'
  inputs: string[]
  guesses: { groupCents: number[]; faces: Face[] }[]
  startedAt: number | null
  finishedAt: number | null
  won: boolean
}

export interface Meta {
  streak: number
  lastWinDate: string | null
}

const dayKey = (date: string) => `day26:anal-friends:${date}`
const META_KEY = 'day26:anal-friends:meta'

export function loadDay(date: string): DaySave | null {
  try {
    const raw = localStorage.getItem(dayKey(date))
    return raw ? (JSON.parse(raw) as DaySave) : null
  } catch {
    return null
  }
}

export function saveDay(date: string, save: DaySave): void {
  try {
    localStorage.setItem(dayKey(date), JSON.stringify(save))
  } catch {
    // Private windows and blocked storage just forget.
  }
}

export function clearDay(date: string): void {
  try {
    localStorage.removeItem(dayKey(date))
  } catch {
    // Nothing to do.
  }
}

export function loadMeta(): Meta {
  try {
    const raw = localStorage.getItem(META_KEY)
    return raw ? (JSON.parse(raw) as Meta) : { streak: 0, lastWinDate: null }
  } catch {
    return { streak: 0, lastWinDate: null }
  }
}

export function saveMeta(meta: Meta): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta))
  } catch {
    // Nothing to do.
  }
}
