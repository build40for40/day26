import { describe, expect, it } from 'vitest'
import { formatTime, MIN_TOTAL_MS, parseScore } from './scores'

const good = { date: '2026-12-07', playerId: 'abcd1234-efgh', name: ' Sam ', totalMs: 12345 }

describe('parseScore', () => {
  it('accepts a good score and tidies the name', () => {
    expect(parseScore(good, '2026-12-07')).toEqual({ ok: true, score: { ...good, name: 'Sam' } })
  })

  it('rejects anything that is not today', () => {
    expect(parseScore(good, '2026-12-08').ok).toBe(false)
  })

  it('rejects a time nobody can read in', () => {
    expect(parseScore({ ...good, totalMs: MIN_TOTAL_MS - 1 }, '2026-12-07').ok).toBe(false)
    expect(parseScore({ ...good, totalMs: 99_999_999 }, '2026-12-07').ok).toBe(false)
    expect(parseScore({ ...good, totalMs: 1234.5 }, '2026-12-07').ok).toBe(false)
  })

  it('rejects a missing name, player or body', () => {
    expect(parseScore({ ...good, name: '   ' }, '2026-12-07').ok).toBe(false)
    expect(parseScore({ ...good, playerId: 'x' }, '2026-12-07').ok).toBe(false)
    expect(parseScore(null, '2026-12-07').ok).toBe(false)
  })
})

describe('formatTime', () => {
  it('shows seconds to a tenth', () => {
    expect(formatTime(12345)).toBe('12.3s')
  })
})
