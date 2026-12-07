import { randInt, randomPuzzleSeed, resolvePuzzleSeed, seededRng } from './daily'

export type Operation = 'add' | 'subtract' | 'multiply' | 'divide'

export interface FlashRound {
  op: Operation
  a: number
  b: number
  answer: number
}

/** Five rounds that alternate between the four operations. */
export const ROUND_OPS: readonly Operation[] = ['add', 'subtract', 'multiply', 'divide', 'add']
export const ROUNDS = ROUND_OPS.length
/** Add and subtract start at 3 digits and gain one with each round, up to 6. */
export const MIN_DIGITS = 3
export const MAX_DIGITS = 6
/** The most answering time one round can add, so a phone call or a locked screen can't wreck a run. */
export const ANSWER_CAP_MS = 60_000

export const SYMBOLS: Record<Operation, string> = { add: '+', subtract: '−', multiply: '×', divide: '÷' }

export const digitsForRound = (round: number) => Math.min(MIN_DIGITS + round, MAX_DIGITS)

const nDigits = (rng: () => number, digits: number) => randInt(rng, 10 ** (digits - 1), 10 ** digits - 1)

function makeRound(rng: () => number, op: Operation, round: number): FlashRound {
  const digits = digitsForRound(round)
  switch (op) {
    case 'add': {
      const a = nDigits(rng, digits)
      const b = nDigits(rng, digits)
      return { op, a, b, answer: a + b }
    }
    case 'subtract': {
      let x = nDigits(rng, digits)
      let y = nDigits(rng, digits)
      while (x === y) y = nDigits(rng, digits)
      if (x < y) [x, y] = [y, x]
      return { op, a: x, b: y, answer: x - y }
    }
    case 'multiply': {
      // Shorter than add and subtract: 3 digits by 1 or 2 digits.
      const a = nDigits(rng, 3)
      const b = rng() < 0.5 ? randInt(rng, 2, 9) : randInt(rng, 11, 99)
      return { op, a, b, answer: a * b }
    }
    case 'divide': {
      // Always a whole answer: pick the divisor and the answer, then multiply.
      const b = randInt(rng, 2, 19)
      const answer = randInt(rng, 10, 99)
      return { op, a: b * answer, b, answer }
    }
  }
}

/** The daily game: maps a London date to one of 365 set daily puzzles, or builds from an explicit seed. */
export function buildFlashGame(dateOrSeed: string): FlashRound[] {
  const rng = seededRng(`day26-flash-${resolvePuzzleSeed(dateOrSeed)}`)
  return ROUND_OPS.map((op, round) => makeRound(rng, op, round))
}

/** A freshly generated random Flash game for signed-in replay rounds. */
export function buildRandomFlashGame(seed = randomPuzzleSeed('flash')): FlashRound[] {
  return buildFlashGame(seed)
}
