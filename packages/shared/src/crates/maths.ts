import type { MathProblem, MathSet, MathTier } from './types'

const MAX_GENERATION_ATTEMPTS = 64

function randInt(min: number, max: number, rng: () => number): number {
  const value = min + Math.floor(rng() * (max - min + 1))
  if (value < min) return min
  if (value > max) return max
  return value
}

function generateEasy(rng: () => number): MathProblem {
  const isAddition = rng() < 0.5
  if (isAddition) {
    const a = randInt(2, 25, rng)
    const b = randInt(2, 25, rng)
    return {
      tier: 'easy',
      expression: `${a} + ${b}`,
      answer: a + b,
      points: 1,
      clears: 1,
    }
  }

  const a = randInt(5, 25, rng)
  const b = randInt(2, a - 2, rng)
  return {
    tier: 'easy',
    expression: `${a} − ${b}`,
    answer: a - b,
    points: 1,
    clears: 1,
  }
}

function generateMedium(rng: () => number): MathProblem {
  const kind = randInt(0, 2, rng)
  if (kind === 0) {
    const a = randInt(12, 65, rng)
    const b = randInt(12, 65, rng)
    return {
      tier: 'medium',
      expression: `${a} + ${b}`,
      answer: a + b,
      points: 3,
      clears: 2,
    }
  }

  if (kind === 1) {
    const a = randInt(30, 95, rng)
    const b = randInt(12, a - 5, rng)
    return {
      tier: 'medium',
      expression: `${a} − ${b}`,
      answer: a - b,
      points: 3,
      clears: 2,
    }
  }

  const a = randInt(3, 12, rng)
  const b = randInt(3, 12, rng)
  return {
    tier: 'medium',
    expression: `${a} × ${b}`,
    answer: a * b,
    points: 3,
    clears: 2,
  }
}

function generateHard(rng: () => number): MathProblem {
  const kind = randInt(0, 2, rng)
  if (kind === 0) {
    const a = randInt(12, 29, rng)
    const b = randInt(3, 9, rng)
    return {
      tier: 'hard',
      expression: `${a} × ${b}`,
      answer: a * b,
      points: 5,
      clears: 3,
    }
  }

  if (kind === 1) {
    const divisor = randInt(3, 15, rng)
    const quotient = randInt(6, 18, rng)
    const dividend = divisor * quotient
    return {
      tier: 'hard',
      expression: `${dividend} ÷ ${divisor}`,
      answer: quotient,
      points: 5,
      clears: 3,
    }
  }

  // Larger 2-digit addition with carrying (55..99 + 45..99)
  const aOnes = randInt(2, 9, rng)
  const bOnes = randInt(10 - aOnes, 9, rng)
  const aTens = randInt(aOnes < 5 ? 6 : 5, 9, rng)
  const bTens = randInt(bOnes < 5 ? 5 : 4, 9, rng)
  const a = aTens * 10 + aOnes
  const b = bTens * 10 + bOnes
  return {
    tier: 'hard',
    expression: `${a} + ${b}`,
    answer: a + b,
    points: 5,
    clears: 3,
  }
}

function generateForTier(tier: MathTier, rng: () => number): MathProblem {
  switch (tier) {
    case 'easy':
      return generateEasy(rng)
    case 'medium':
      return generateMedium(rng)
    case 'hard':
      return generateHard(rng)
  }
}

export function generateMathProblem(
  tier: MathTier,
  rng: () => number = Math.random,
  excludeAnswers?: ReadonlySet<number>,
): MathProblem {
  let candidate = generateForTier(tier, rng)
  if (!excludeAnswers || excludeAnswers.size === 0) {
    return candidate
  }

  for (let attempt = 1; attempt < MAX_GENERATION_ATTEMPTS; attempt++) {
    if (!excludeAnswers.has(candidate.answer)) {
      return candidate
    }
    candidate = generateForTier(tier, rng)
  }

  return candidate
}

export function generateMathSet(rng: () => number = Math.random): MathSet {
  const easy = generateMathProblem('easy', rng)
  const medium = generateMathProblem('medium', rng, new Set([easy.answer]))
  const hard = generateMathProblem('hard', rng, new Set([easy.answer, medium.answer]))
  return { easy, medium, hard }
}

export function replaceMathProblem(
  set: MathSet,
  solvedTier: MathTier,
  rng: () => number = Math.random,
): MathSet {
  const exclude = new Set<number>([set.easy.answer, set.medium.answer, set.hard.answer])
  const replacement = generateMathProblem(solvedTier, rng, exclude)
  return {
    ...set,
    [solvedTier]: replacement,
  }
}

const INTEGER_INPUT_RE = /^-?\d+$/

export function matchMathAnswer(set: MathSet, rawInput: string): MathProblem | null {
  const trimmed = rawInput.trim()
  if (!INTEGER_INPUT_RE.test(trimmed)) {
    return null
  }

  const parsed = Number.parseInt(trimmed, 10)
  if (!Number.isSafeInteger(parsed)) {
    return null
  }

  const tiers: readonly MathTier[] = ['easy', 'medium', 'hard']
  for (const tier of tiers) {
    const problem = set[tier]
    if (problem.answer === parsed) {
      return problem
    }
  }

  return null
}
