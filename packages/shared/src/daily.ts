const TIME_ZONE = 'Europe/London'

/** Today's date as YYYY-MM-DD in London, so the daily game turns over at London midnight for everyone. */
export function londonDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/** A friendly date for the page, like "Mon 7 Dec". */
export function londonDateLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)))
}

/** FNV-1a: turns any string into a 32 bit seed. */
export function seedFromString(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** mulberry32: a small seeded random number generator, so a date always gives the same game. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A whole number from min to max, both included. */
export function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1))
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 86_400_000
/** Anchor date for the 365-day daily puzzle rotation (Day 26 launch date). */
const DAILY_PUZZLE_EPOCH_MS = Date.UTC(2026, 11, 7)

/** Number of set daily puzzle inputs in the repeating year-long cycle. */
export const DAILY_PUZZLE_COUNT = 365

/** All 365 canonical daily puzzle inputs (`day-001` through `day-365`). */
export const DAILY_PUZZLE_INPUTS: readonly string[] = Object.freeze(
  Array.from({ length: DAILY_PUZZLE_COUNT }, (_, i) => `day-${String(i + 1).padStart(3, '0')}`),
)

/** True when `value` is a `YYYY-MM-DD` calendar date string. */
export function isDateString(value: string): boolean {
  return DATE_PATTERN.test(value)
}

/**
 * Deterministic 0-based index (`0..364`) into the 365 set daily puzzles for a `YYYY-MM-DD` date.
 * Consecutive calendar days always step by +1 mod 365, including across leap years.
 */
export function dailyPuzzleIndex(date: string): number {
  if (!DATE_PATTERN.test(date)) {
    return seedFromString(date) % DAILY_PUZZLE_COUNT
  }
  const [y, m, d] = date.split('-').map(Number)
  const days = Math.round((Date.UTC(y!, m! - 1, d!) - DAILY_PUZZLE_EPOCH_MS) / DAY_MS)
  return ((days % DAILY_PUZZLE_COUNT) + DAILY_PUZZLE_COUNT) % DAILY_PUZZLE_COUNT
}

/** Canonical daily puzzle input (`day-001`..`day-365`) for a London `YYYY-MM-DD` date. */
export function dailyPuzzleInput(date: string): string {
  return DAILY_PUZZLE_INPUTS[dailyPuzzleIndex(date)]!
}

/**
 * Resolves a date or custom seed into a puzzle seed:
 * - `YYYY-MM-DD` dates map to one of the 365 canonical daily puzzle inputs (`day-001`..`day-365`).
 * - Any other string (such as a `day-NNN` input or a `randomPuzzleSeed()` string) is returned unchanged.
 */
export function resolvePuzzleSeed(dateOrSeed: string): string {
  return DATE_PATTERN.test(dateOrSeed) ? dailyPuzzleInput(dateOrSeed) : dateOrSeed
}

/** Creates a seeded PRNG from any string seed. */
export function seededRng(seed: string): () => number {
  return mulberry32(seedFromString(seed))
}

/** Generates a fresh random seed string for signed-in "Play again" rounds. */
export function randomPuzzleSeed(prefix = 'random'): string {
  const bytes = new Uint32Array(2)
  const webCrypto = (globalThis as { crypto?: { getRandomValues?: (arr: Uint32Array) => Uint32Array } }).crypto
  if (typeof webCrypto?.getRandomValues === 'function') {
    webCrypto.getRandomValues(bytes)
  } else {
    bytes[0] = (Date.now() ^ Math.floor(Math.random() * 0x100000000)) >>> 0
    bytes[1] = Math.floor(Math.random() * 0x100000000) >>> 0
  }
  const hex = Array.from(bytes, (n) => n.toString(16).padStart(8, '0')).join('')
  return `${prefix}-${hex}`
}
