import { describe, expect, it } from 'vitest'
import { buildFlashGame } from './flash'
import { formatTime, MIN_TOTAL_MS, parseScore } from './scores'

const answers = buildFlashGame('2026-12-07').map((r) => r.answer)
const good = { date: '2026-12-07', name: ' Sam ', totalMs: 12345, answers }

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

  it('rejects a game that was not five out of five', () => {
    const oneWrong = [...answers.slice(0, 4), answers[4]! + 1]
    expect(parseScore({ ...good, answers: oneWrong }, '2026-12-07').ok).toBe(false)
    expect(parseScore({ ...good, answers: answers.slice(0, 4) }, '2026-12-07').ok).toBe(false)
    expect(parseScore({ ...good, answers: undefined }, '2026-12-07').ok).toBe(false)
  })

  it('rejects a missing name or body', () => {
    expect(parseScore({ ...good, name: '   ' }, '2026-12-07').ok).toBe(false)
    expect(parseScore(null, '2026-12-07').ok).toBe(false)
  })
})

describe('formatTime', () => {
  it('shows seconds to a tenth', () => {
    expect(formatTime(12345)).toBe('12.3s')
  })
})
