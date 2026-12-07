import { describe, expect, it } from 'vitest'
import { DAILY_PUZZLE_COUNT, DAILY_PUZZLE_INPUTS, dailyPuzzleInput } from './daily'
import { buildFlashGame, buildRandomFlashGame, digitsForRound, ROUND_OPS, ROUNDS } from './flash'

const digits = (n: number) => String(n).length

describe('buildFlashGame', () => {
  it('is the same for everyone on a day and changes the next day', () => {
    expect(buildFlashGame('2026-12-07')).toEqual(buildFlashGame('2026-12-07'))
    expect(buildFlashGame('2026-12-07')).not.toEqual(buildFlashGame('2026-12-08'))
    expect(buildFlashGame('2026-12-07')).toEqual(buildFlashGame(dailyPuzzleInput('2026-12-07')))
    expect(buildFlashGame('2026-12-07')).toEqual(buildFlashGame('2027-12-07'))
  })

  it('has five rounds that alternate the operations', () => {
    const game = buildFlashGame('2026-12-07')
    expect(game).toHaveLength(ROUNDS)
    expect(game.map((r) => r.op)).toEqual([...ROUND_OPS])
  })

  it('generates valid games across all 365 daily puzzle inputs', () => {
    expect(DAILY_PUZZLE_INPUTS).toHaveLength(DAILY_PUZZLE_COUNT)
    expect([0, 1, 2, 3, 4].map(digitsForRound)).toEqual([3, 4, 5, 6, 6])
    const seen = new Set<string>()
    for (const input of DAILY_PUZZLE_INPUTS) {
      const game = buildFlashGame(input)
      expect(game).toHaveLength(ROUNDS)
      expect(game.map((r) => r.op)).toEqual([...ROUND_OPS])
      expect(digits(game[0]!.a)).toBe(3)
      expect(digits(game[0]!.b)).toBe(3)
      expect(digits(game[1]!.a)).toBe(4)
      expect(digits(game[1]!.b)).toBe(4)
      expect(digits(game[2]!.a)).toBe(3)
      expect(game[2]!.b).toBeLessThan(100)
      expect(game[3]!.b).toBeGreaterThanOrEqual(2)
      expect(game[3]!.b).toBeLessThan(20)
      expect(digits(game[4]!.a)).toBe(6)
      expect(digits(game[4]!.b)).toBe(6)
      for (const round of game) {
        const expected = { add: round.a + round.b, subtract: round.a - round.b, multiply: round.a * round.b, divide: round.a / round.b }[round.op]
        expect(round.answer).toBe(expected)
        expect(Number.isInteger(round.answer)).toBe(true)
        expect(round.answer).toBeGreaterThan(0)
      }
      seen.add(JSON.stringify(game))
    }
    expect(seen.size).toBe(DAILY_PUZZLE_COUNT)
  })
})

describe('buildRandomFlashGame', () => {
  it('generates valid random games for replays', () => {
    const first = buildRandomFlashGame()
    const second = buildRandomFlashGame()
    expect(first).toHaveLength(ROUNDS)
    expect(second).toHaveLength(ROUNDS)
    expect(first.map((r) => r.op)).toEqual([...ROUND_OPS])
    expect(first).not.toEqual(second)
    expect(buildRandomFlashGame('flash-fixed')).toEqual(buildRandomFlashGame('flash-fixed'))
  })
})
