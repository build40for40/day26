import { describe, expect, it } from 'vitest'
import { buildFlashGame } from '@day26/shared'
import { FlashGame } from './game'

const rounds = buildFlashGame('2026-12-07')

function playRound(game: FlashGame, t: number, holdFor: number) {
  game.pressStart(t)
  game.pressEnd(t + holdFor)
  return game.submit(String(game.current!.answer), t + holdFor + 5000)
}

describe('FlashGame', () => {
  it('adds up the hold time over five right answers', () => {
    const game = new FlashGame(rounds)
    let t = 0
    for (let i = 0; i < 5; i++) {
      expect(playRound(game, t, 1000)).toBe('correct')
      t += 20000
    }
    expect(game.status).toBe('done')
    expect(game.holdMs).toBe(5000)
  })

  it('does not count the time spent working the sum out', () => {
    const game = new FlashGame(rounds)
    game.pressStart(0)
    game.pressEnd(800)
    game.submit(String(rounds[0]!.answer), 60_000)
    expect(game.holdMs).toBe(800)
  })

  it('adds every extra look to the time', () => {
    const game = new FlashGame(rounds)
    game.pressStart(0)
    game.pressEnd(1000)
    game.pressStart(5000)
    game.pressEnd(5700)
    expect(game.holdMs).toBe(1700)
    game.pressStart(9000)
    expect(game.elapsed(9200)).toBe(1900)
  })

  it('ends the game on a wrong answer', () => {
    const game = new FlashGame(rounds)
    game.pressStart(0)
    game.pressEnd(500)
    expect(game.submit('0', 1000)).toBe('wrong')
    expect(game.status).toBe('over')
    game.pressStart(2000)
    expect(game.looking).toBe(false)
  })

  it('treats a blank answer as wrong', () => {
    const game = new FlashGame(rounds)
    game.pressStart(0)
    game.pressEnd(500)
    expect(game.submit('  ', 1000)).toBe('wrong')
  })

  it('needs a look before an answer counts', () => {
    const game = new FlashGame(rounds)
    expect(game.submit(String(rounds[0]!.answer), 1000)).toBe('no-look')
    expect(game.status).toBe('playing')
  })

  it('needs a fresh look each round', () => {
    const game = new FlashGame(rounds)
    playRound(game, 0, 500)
    expect(game.hasLooked).toBe(false)
    expect(game.submit(String(game.current!.answer), 30_000)).toBe('no-look')
  })
})
