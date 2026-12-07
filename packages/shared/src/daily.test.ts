import { describe, expect, it } from 'vitest'
import { londonDate, londonDateLabel, mulberry32, seedFromString } from './daily'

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
