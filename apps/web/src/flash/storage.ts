/** What this device remembers about the daily game. localStorage can throw, so every call is guarded. */
export interface Attempt {
  status: 'started' | 'over' | 'done'
  totalMs?: number
  holdMs?: number
  posted?: boolean
}

const key = (date: string) => `day26:flash:${date}`

export function loadAttempt(date: string): Attempt | null {
  try {
    const raw = localStorage.getItem(key(date))
    return raw ? (JSON.parse(raw) as Attempt) : null
  } catch {
    return null
  }
}

export function saveAttempt(date: string, attempt: Attempt): void {
  try {
    localStorage.setItem(key(date), JSON.stringify(attempt))
  } catch {
    // Private windows and blocked storage just forget.
  }
}

export function playerId(): string {
  try {
    const saved = localStorage.getItem('day26:player')
    if (saved) return saved
    const fresh = crypto.randomUUID()
    localStorage.setItem('day26:player', fresh)
    return fresh
  } catch {
    return crypto.randomUUID()
  }
}

export function savedName(): string {
  try {
    return localStorage.getItem('day26:name') ?? ''
  } catch {
    return ''
  }
}

export function saveName(name: string): void {
  try {
    localStorage.setItem('day26:name', name)
  } catch {
    // Nothing to do.
  }
}
