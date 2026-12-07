import type { FlashRound } from '@day26/shared'

export type Status = 'playing' | 'over' | 'done'
export type Result = 'correct' | 'wrong' | 'no-look'

/**
 * One play of the daily Flash game. The numbers are only visible while the button is held, and every
 * moment held counts towards the score, including extra looks. Time spent working the sum out doesn't.
 */
export class FlashGame {
  readonly rounds: FlashRound[]
  round = 0
  status: Status = 'playing'
  /** Total time the button was held, over every round. */
  holdMs = 0
  private pressedAt: number | null = null
  private looked = false

  constructor(rounds: FlashRound[]) {
    this.rounds = rounds
  }

  get current(): FlashRound | undefined {
    return this.rounds[this.round]
  }

  get looking(): boolean {
    return this.pressedAt !== null
  }

  /** Whether the numbers have been seen this round, so an answer can be given. */
  get hasLooked(): boolean {
    return this.looked || this.looking
  }

  pressStart(now: number): void {
    if (this.status !== 'playing' || this.pressedAt !== null) return
    this.pressedAt = now
  }

  pressEnd(now: number): void {
    if (this.pressedAt === null) return
    this.holdMs += Math.max(0, now - this.pressedAt)
    this.pressedAt = null
    this.looked = true
  }

  /** Total hold so far, counting a look that is still going. */
  elapsed(now: number): number {
    return this.holdMs + (this.pressedAt === null ? 0 : Math.max(0, now - this.pressedAt))
  }

  submit(answer: string, now: number): Result {
    if (this.status !== 'playing' || !this.current) return 'wrong'
    this.pressEnd(now)
    if (!this.looked) return 'no-look'
    if (Number(answer.trim()) !== this.current.answer || answer.trim() === '') {
      this.status = 'over'
      return 'wrong'
    }
    this.round += 1
    this.looked = false
    if (this.round >= this.rounds.length) this.status = 'done'
    return 'correct'
  }
}
