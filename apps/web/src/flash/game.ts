import { ANSWER_CAP_MS, type FlashRound } from '@day26/shared'

export type Status = 'playing' | 'done'
export type Result = 'correct' | 'wrong' | 'no-look'

/**
 * One play of the daily Flash game. The numbers are only visible while the button is held. A round's time
 * is the time held plus the time not holding between the first look and the answer (waiting between looks
 * and working the sum out), and that second part is capped per round so a phone call can't wreck a run.
 */
export class FlashGame {
  readonly rounds: FlashRound[]
  round = 0
  status: Status = 'playing'
  /** Time held, over the finished rounds. */
  holdMs = 0
  /** Time answering (not holding), over the finished rounds. */
  answerMs = 0
  /** What the player typed for each finished round, right or wrong. */
  answers: number[] = []
  correct = 0
  private roundHold = 0
  private roundStart: number | null = null
  private pressedAt: number | null = null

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
    return this.roundStart !== null
  }

  /** Only a game with every round right can go on the leaderboard. */
  get allCorrect(): boolean {
    return this.status === 'done' && this.correct === this.rounds.length
  }

  /** The score: everything held plus everything spent answering. */
  get totalMs(): number {
    return this.holdMs + this.answerMs
  }

  pressStart(now: number): void {
    if (this.status !== 'playing' || this.pressedAt !== null) return
    this.pressedAt = now
    this.roundStart ??= now
  }

  pressEnd(now: number): void {
    if (this.pressedAt === null) return
    this.roundHold += Math.max(0, now - this.pressedAt)
    this.pressedAt = null
  }

  private liveHold(now: number): number {
    return this.pressedAt === null ? 0 : Math.max(0, now - this.pressedAt)
  }

  /** Time this round spent not holding, between the first look and now. */
  private thinking(now: number): number {
    if (this.roundStart === null) return 0
    const notHolding = now - this.roundStart - this.roundHold - this.liveHold(now)
    return Math.min(ANSWER_CAP_MS, Math.max(0, notHolding))
  }

  /** Total so far, counting the round in progress, for the clock on screen. */
  elapsed(now: number): number {
    return this.totalMs + this.roundHold + this.liveHold(now) + this.thinking(now)
  }

  submit(answer: string, now: number): Result {
    if (this.status !== 'playing' || !this.current) return 'wrong'
    this.pressEnd(now)
    if (this.roundStart === null) return 'no-look'
    // A wrong answer doesn't end the game: every round is played, but only five out of five can be posted.
    const typed = answer.trim() === '' ? Number.NaN : Number(answer.trim())
    const isRight = typed === this.current.answer
    this.answers.push(Number.isFinite(typed) ? typed : -1)
    if (isRight) this.correct += 1
    this.holdMs += this.roundHold
    this.answerMs += this.thinking(now)
    this.roundHold = 0
    this.roundStart = null
    this.round += 1
    if (this.round >= this.rounds.length) this.status = 'done'
    return isRight ? 'correct' : 'wrong'
  }
}
