import { describe, expect, it } from 'vitest'
import { ANSWER_CAP_MS, buildFlashGame } from '@day26/shared'
import { FlashGame } from './game'

const rounds = buildFlashGame('2026-12-07')
const right = (game: FlashGame) => String(game.current!.answer)

/** Look for `hold` ms starting at t, then answer `think` ms after letting go. */
function playRound(game: FlashGame, t: number, hold: number, think: number) {
  game.pressStart(t)
  game.pressEnd(t + hold)
  return game.submit(right(game), t + hold + think)
}

describe('FlashGame', () => {
  it('adds the hold and the answer time for each round into the score', () => {
    const game = new FlashGame(rounds)
    let t = 0
    for (let i = 0; i < 5; i++) {
      expect(playRound(game, t, 1000, 4000)).toBe('correct')
      t += 100_000
    }
    expect(game.status).toBe('done')
    expect(game.allCorrect).toBe(true)
    expect(game.answers).toEqual(rounds.map((r) => r.answer))
    expect(game.holdMs).toBe(5000)
    expect(game.answerMs).toBe(20_000)
    expect(game.totalMs).toBe(25_000)
  })

  it('counts waiting between looks as answer time', () => {
    const game = new FlashGame(rounds)
    game.pressStart(0)
    game.pressEnd(1000) // looked 1s
    game.pressStart(6000) // 5s later, looks again
    game.pressEnd(6700) // 0.7s
    game.submit(right(game), 9700) // 3s to answer
    expect(game.holdMs).toBe(1700)
    expect(game.answerMs).toBe(8000)
  })

  it('caps the answer time of a round', () => {
    const game = new FlashGame(rounds)
    playRound(game, 0, 1000, 10 * 60_000)
    expect(game.answerMs).toBe(ANSWER_CAP_MS)
    expect(game.holdMs).toBe(1000)
  })

  it('starts the answer clock at the first look, not the start of the round', () => {
    const game = new FlashGame(rounds)
    playRound(game, 50_000, 800, 2000)
    expect(game.answerMs).toBe(2000)
    // The next round's clock starts at its own first look, however long it sits there.
    playRound(game, 500_000, 800, 1000)
    expect(game.answerMs).toBe(3000)
  })

  it('shows a running total including the round in progress', () => {
    const game = new FlashGame(rounds)
    game.pressStart(0)
    expect(game.elapsed(1500)).toBe(1500)
    game.pressEnd(1500)
    expect(game.elapsed(4500)).toBe(4500)
  })

  it('carries on after a wrong answer, but the game is no longer all correct', () => {
    const game = new FlashGame(rounds)
    game.pressStart(0)
    game.pressEnd(500)
    expect(game.submit('0', 1000)).toBe('wrong')
    expect(game.status).toBe('playing')
    expect(game.round).toBe(1)
    expect(game.totalMs).toBe(1000)
    let t = 100_000
    while (game.status === 'playing') {
      expect(playRound(game, t, 500, 500)).toBe('correct')
      t += 100_000
    }
    expect(game.correct).toBe(4)
    expect(game.allCorrect).toBe(false)
    expect(game.answers[0]).toBe(0)
  })

  it('treats a blank answer as wrong', () => {
    const game = new FlashGame(rounds)
    game.pressStart(0)
    game.pressEnd(500)
    expect(game.submit('  ', 1000)).toBe('wrong')
    expect(game.correct).toBe(0)
  })

  it('needs a look before an answer counts, and a fresh look each round', () => {
    const game = new FlashGame(rounds)
    expect(game.submit(right(game), 1000)).toBe('no-look')
    playRound(game, 0, 500, 500)
    expect(game.hasLooked).toBe(false)
    expect(game.submit(right(game), 30_000)).toBe('no-look')
  })
})
