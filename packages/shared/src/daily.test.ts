import { describe, expect, it } from 'vitest'
import {
  DAILY_PUZZLE_COUNT,
  DAILY_PUZZLE_INPUTS,
  dailyPuzzleIndex,
  dailyPuzzleInput,
  isDateString,
  londonDate,
  londonDateLabel,
  mulberry32,
  randomPuzzleSeed,
  resolvePuzzleSeed,
  seededRng,
  seedFromString,
} from './daily'

describe('londonDate', () => {
  it('uses London time, not UTC', () => {
    // 23:30 UTC on 30 June is already 1 July in London (BST).
    expect(londonDate(new Date('2026-06-30T23:30:00Z'))).toBe('2026-07-01')
    // In winter London matches UTC.
    expect(londonDate(new Date('2026-12-07T23:30:00Z'))).toBe('2026-12-07')
  })

  it('labels a date', () => {
    expect(londonDateLabel('2026-12-07')).toBe('Mon 7 Dec')
  })
})

describe('seeded random', () => {
  it('gives the same numbers for the same seed', () => {
    const a = mulberry32(seedFromString('2026-12-07'))
    const b = mulberry32(seedFromString('2026-12-07'))
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
  })

  it('differs between seeds', () => {
    expect(mulberry32(seedFromString('a'))()).not.toBe(mulberry32(seedFromString('b'))())
  })
})

describe('365 daily puzzle inputs', () => {
  it('exposes 365 unique canonical inputs from day-001 to day-365', () => {
    expect(DAILY_PUZZLE_COUNT).toBe(365)
    expect(DAILY_PUZZLE_INPUTS).toHaveLength(365)
    expect(new Set(DAILY_PUZZLE_INPUTS).size).toBe(365)
    expect(DAILY_PUZZLE_INPUTS[0]).toBe('day-001')
    expect(DAILY_PUZZLE_INPUTS[364]).toBe('day-365')
  })

  it('maps 365 consecutive calendar days to all 365 inputs and wraps on day 366', () => {
    const start = Date.UTC(2026, 11, 7)
    const seen = new Set<string>()
    for (let i = 0; i < 365; i++) {
      const date = new Date(start + i * 86_400_000).toISOString().slice(0, 10)
      expect(dailyPuzzleIndex(date)).toBe(i)
      const input = dailyPuzzleInput(date)
      expect(input).toBe(DAILY_PUZZLE_INPUTS[i])
      seen.add(input)
    }
    expect(seen.size).toBe(365)
    // 365 days after 2026-12-07 is 2027-12-07, which wraps back to day-001.
    expect(dailyPuzzleInput('2027-12-07')).toBe('day-001')
  })

  it('handles leap years and pre-launch dates cleanly', () => {
    // 2028 is a leap year: Feb 28 -> Feb 29 -> Mar 1 still step by +1 mod 365.
    const feb28 = dailyPuzzleIndex('2028-02-28')
    const feb29 = dailyPuzzleIndex('2028-02-29')
    const mar01 = dailyPuzzleIndex('2028-03-01')
    expect(feb29).toBe((feb28 + 1) % 365)
    expect(mar01).toBe((feb29 + 1) % 365)

    // Day before launch wraps to the final slot (index 364, day-365).
    expect(dailyPuzzleIndex('2026-12-06')).toBe(364)
    expect(dailyPuzzleInput('2026-12-06')).toBe('day-365')
  })

  it('resolves YYYY-MM-DD dates to daily inputs and passes custom seeds through unchanged', () => {
    expect(isDateString('2026-12-07')).toBe(true)
    expect(isDateString('day-001')).toBe(false)
    expect(resolvePuzzleSeed('2026-12-07')).toBe('day-001')
    expect(resolvePuzzleSeed('day-001')).toBe('day-001')
    expect(resolvePuzzleSeed('random-deadbeef')).toBe('random-deadbeef')
  })
})

describe('randomPuzzleSeed and seededRng', () => {
  it('generates distinct non-date seeds with the given prefix', () => {
    const seeds = new Set(Array.from({ length: 50 }, () => randomPuzzleSeed('flash')))
    expect(seeds.size).toBe(50)
    for (const seed of seeds) {
      expect(seed.startsWith('flash-')).toBe(true)
      expect(isDateString(seed)).toBe(false)
      expect(resolvePuzzleSeed(seed)).toBe(seed)
    }
  })

  it('produces a deterministic RNG from any seed string', () => {
    const a = seededRng('random-1234567890abcdef')
    const b = seededRng('random-1234567890abcdef')
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
  })
})
