import { describe, expect, it } from 'vitest'
import { buildFlashGame, digitsForRound, ROUND_OPS, ROUNDS } from './flash'

const digits = (n: number) => String(n).length

describe('buildFlashGame', () => {
  it('is the same for everyone on a day and changes the next day', () => {
    expect(buildFlashGame('2026-12-07')).toEqual(buildFlashGame('2026-12-07'))
    expect(buildFlashGame('2026-12-07')).not.toEqual(buildFlashGame('2026-12-08'))
  })

  it('has five rounds that alternate the operations', () => {
    const game = buildFlashGame('2026-12-07')
    expect(game).toHaveLength(ROUNDS)
    expect(game.map((r) => r.op)).toEqual([...ROUND_OPS])
  })

  it('grows add and subtract from 3 digits to 6', () => {
    expect([0, 1, 2, 3, 4].map(digitsForRound)).toEqual([3, 4, 5, 6, 6])
    for (let day = 1; day <= 60; day++) {
      const game = buildFlashGame(`2026-12-${String(day).padStart(2, '0')}`)
      expect(digits(game[0]!.a)).toBe(3)
      expect(digits(game[0]!.b)).toBe(3)
      expect(digits(game[1]!.a)).toBe(4)
      expect(digits(game[1]!.b)).toBe(4)
      expect(digits(game[4]!.a)).toBe(6)
      expect(digits(game[4]!.b)).toBe(6)
    }
  })

  it('always has a correct, whole, positive answer', () => {
    for (let day = 1; day <= 200; day++) {
      for (const round of buildFlashGame(`day-${day}`)) {
        const expected = { add: round.a + round.b, subtract: round.a - round.b, multiply: round.a * round.b, divide: round.a / round.b }[round.op]
        expect(round.answer).toBe(expected)
        expect(Number.isInteger(round.answer)).toBe(true)
        expect(round.answer).toBeGreaterThan(0)
      }
    }
  })

  it('keeps multiply and divide shorter than add and subtract', () => {
    for (let day = 1; day <= 200; day++) {
      const game = buildFlashGame(`day-${day}`)
      expect(digits(game[2]!.a)).toBe(3)
      expect(game[2]!.b).toBeLessThan(100)
      expect(game[3]!.b).toBeLessThan(20)
    }
  })
})
