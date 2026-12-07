import { describe, expect, it } from 'vitest'
import { formatHold, MIN_HOLD_MS, parseScore } from './scores'

const good = { date: '2026-12-07', playerId: 'abcd1234-efgh', name: ' Sam ', holdMs: 12345 }

describe('parseScore', () => {
  it('accepts a good score and tidies the name', () => {
    expect(parseScore(good, '2026-12-07')).toEqual({ ok: true, score: { ...good, name: 'Sam' } })
  })

  it('rejects anything that is not today', () => {
    expect(parseScore(good, '2026-12-08').ok).toBe(false)
  })

  it('rejects a time nobody can read in', () => {
    expect(parseScore({ ...good, holdMs: MIN_HOLD_MS - 1 }, '2026-12-07').ok).toBe(false)
    expect(parseScore({ ...good, holdMs: 99_999_999 }, '2026-12-07').ok).toBe(false)
    expect(parseScore({ ...good, holdMs: 1234.5 }, '2026-12-07').ok).toBe(false)
  })

  it('rejects a missing name, player or body', () => {
    expect(parseScore({ ...good, name: '   ' }, '2026-12-07').ok).toBe(false)
    expect(parseScore({ ...good, playerId: 'x' }, '2026-12-07').ok).toBe(false)
    expect(parseScore(null, '2026-12-07').ok).toBe(false)
  })
})

describe('formatHold', () => {
  it('shows seconds to a tenth', () => {
    expect(formatHold(12345)).toBe('12.3s')
  })
})
