import { describe, expect, it } from 'vitest'
import {
  generateMathProblem,
  generateMathSet,
  matchMathAnswer,
  replaceMathProblem,
} from './maths'
import type { MathProblem, MathSet, MathTier } from './types'

function createRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface ParsedExpression {
  left: number
  operator: '+' | '−' | '×' | '÷'
  right: number
  value: number
}

function parseAndEvaluate(expression: string): ParsedExpression {
  const match = /^(\d+) ([+−×÷]) (\d+)$/.exec(expression)
  if (!match) {
    throw new Error(`Invalid expression format: "${expression}"`)
  }

  const left = Number(match[1])
  const operator = match[2] as '+' | '−' | '×' | '÷'
  const right = Number(match[3])

  switch (operator) {
    case '+':
      return { left, operator, right, value: left + right }
    case '−':
      return { left, operator, right, value: left - right }
    case '×':
      return { left, operator, right, value: left * right }
    case '÷':
      expect(left % right).toBe(0)
      return { left, operator, right, value: left / right }
  }
}

describe('generateMathProblem', () => {
  it('generates valid easy problems across 500 iterations', () => {
    const rng = createRng(101)
    const operators = new Set<string>()

    for (let i = 0; i < 500; i++) {
      const problem = generateMathProblem('easy', rng)
      expect(problem.tier).toBe('easy')
      expect(problem.points).toBe(1)
      expect(problem.clears).toBe(1)
      expect(Number.isInteger(problem.answer)).toBe(true)
      expect(problem.answer).toBeGreaterThan(0)

      const parsed = parseAndEvaluate(problem.expression)
      expect(parsed.value).toBe(problem.answer)
      expect(['+', '−']).toContain(parsed.operator)
      expect(parsed.left).toBeGreaterThanOrEqual(2)
      expect(parsed.left).toBeLessThanOrEqual(25)
      expect(parsed.right).toBeGreaterThanOrEqual(2)
      expect(parsed.right).toBeLessThanOrEqual(25)
      operators.add(parsed.operator)
    }

    expect(operators).toEqual(new Set(['+', '−']))
  })

  it('generates valid medium problems across 500 iterations', () => {
    const rng = createRng(202)
    const operators = new Set<string>()

    for (let i = 0; i < 500; i++) {
      const problem = generateMathProblem('medium', rng)
      expect(problem.tier).toBe('medium')
      expect(problem.points).toBe(3)
      expect(problem.clears).toBe(2)
      expect(Number.isInteger(problem.answer)).toBe(true)
      expect(problem.answer).toBeGreaterThan(0)

      const parsed = parseAndEvaluate(problem.expression)
      expect(parsed.value).toBe(problem.answer)
      expect(['+', '−', '×']).toContain(parsed.operator)

      if (parsed.operator === '×') {
        expect(parsed.left).toBeGreaterThanOrEqual(3)
        expect(parsed.left).toBeLessThanOrEqual(12)
        expect(parsed.right).toBeGreaterThanOrEqual(3)
        expect(parsed.right).toBeLessThanOrEqual(12)
      } else {
        expect(parsed.left).toBeGreaterThanOrEqual(10)
        expect(parsed.left).toBeLessThanOrEqual(99)
        expect(parsed.right).toBeGreaterThanOrEqual(10)
        expect(parsed.right).toBeLessThanOrEqual(99)
      }

      operators.add(parsed.operator)
    }

    expect(operators).toEqual(new Set(['+', '−', '×']))
  })

  it('generates valid hard problems across 500 iterations', () => {
    const rng = createRng(303)
    const operators = new Set<string>()

    for (let i = 0; i < 500; i++) {
      const problem = generateMathProblem('hard', rng)
      expect(problem.tier).toBe('hard')
      expect(problem.points).toBe(5)
      expect(problem.clears).toBe(3)
      expect(Number.isInteger(problem.answer)).toBe(true)
      expect(problem.answer).toBeGreaterThan(0)

      const parsed = parseAndEvaluate(problem.expression)
      expect(parsed.value).toBe(problem.answer)
      expect(['×', '÷', '+']).toContain(parsed.operator)

      if (parsed.operator === '×') {
        expect(parsed.left).toBeGreaterThanOrEqual(12)
        expect(parsed.left).toBeLessThanOrEqual(29)
        expect(parsed.right).toBeGreaterThanOrEqual(3)
        expect(parsed.right).toBeLessThanOrEqual(9)
      } else if (parsed.operator === '÷') {
        expect(parsed.right).toBeGreaterThanOrEqual(3)
        expect(parsed.right).toBeLessThanOrEqual(15)
        expect(problem.answer).toBeGreaterThanOrEqual(6)
        expect(problem.answer).toBeLessThanOrEqual(18)
      } else {
        expect(parsed.left).toBeGreaterThanOrEqual(55)
        expect(parsed.left).toBeLessThanOrEqual(99)
        expect(parsed.right).toBeGreaterThanOrEqual(45)
        expect(parsed.right).toBeLessThanOrEqual(99)
        expect((parsed.left % 10) + (parsed.right % 10)).toBeGreaterThanOrEqual(10)
      }

      operators.add(parsed.operator)
    }

    expect(operators).toEqual(new Set(['×', '÷', '+']))
  })

  it('avoids excluded answers and terminates safely on fallback', () => {
    const rng = createRng(404)
    const excluded = new Set([10, 12, 15, 18, 20])
    for (let i = 0; i < 200; i++) {
      const problem = generateMathProblem('easy', rng, excluded)
      expect(excluded.has(problem.answer)).toBe(false)
    }

    // Constant RNG always yields the same answer; max-attempts fallback must still return cleanly
    const constantRng = () => 0.1
    const first = generateMathProblem('easy', constantRng)
    const fallback = generateMathProblem('easy', constantRng, new Set([first.answer]))
    expect(fallback.answer).toBe(first.answer)
  })
})

describe('generateMathSet', () => {
  it('generates three strictly distinct answers across 500 sets', () => {
    const rng = createRng(505)
    for (let i = 0; i < 500; i++) {
      const set = generateMathSet(rng)
      expect(set.easy.tier).toBe('easy')
      expect(set.medium.tier).toBe('medium')
      expect(set.hard.tier).toBe('hard')

      const unique = new Set([set.easy.answer, set.medium.answer, set.hard.answer])
      expect(unique.size).toBe(3)
    }
  })

  it('is deterministic for a given seeded RNG', () => {
    expect(generateMathSet(createRng(777))).toEqual(generateMathSet(createRng(777)))
  })
})

describe('replaceMathProblem', () => {
  it('replaces only the solved tier and keeps all answers distinct', () => {
    const rng = createRng(606)
    const tiers: readonly MathTier[] = ['easy', 'medium', 'hard']
    let current = generateMathSet(rng)

    for (let i = 0; i < 300; i++) {
      const solvedTier = tiers[i % tiers.length]!
      const prevEasy = current.easy
      const prevMedium = current.medium
      const prevHard = current.hard
      const solvedAnswer = current[solvedTier].answer

      const next = replaceMathProblem(current, solvedTier, rng)

      // Does not mutate previous set
      expect(current.easy).toBe(prevEasy)
      expect(current.medium).toBe(prevMedium)
      expect(current.hard).toBe(prevHard)

      // Only the solved tier changed
      for (const tier of tiers) {
        if (tier !== solvedTier) {
          expect(next[tier]).toBe(current[tier])
        }
      }

      // Replacement has distinct answer from the other two AND the just-solved answer
      const unique = new Set([next.easy.answer, next.medium.answer, next.hard.answer])
      expect(unique.size).toBe(3)
      expect(next[solvedTier].answer).not.toBe(solvedAnswer)
      expect(next[solvedTier].tier).toBe(solvedTier)

      current = next
    }
  })
})

describe('matchMathAnswer', () => {
  const sampleSet: MathSet = {
    easy: { tier: 'easy', expression: '7 + 8', answer: 15, points: 1, clears: 1 },
    medium: { tier: 'medium', expression: '7 × 8', answer: 56, points: 3, clears: 2 },
    hard: { tier: 'hard', expression: '16 × 7', answer: 112, points: 5, clears: 3 },
  }

  it('matches valid integer inputs for each tier including whitespace', () => {
    const cases: Array<[string, MathProblem]> = [
      ['15', sampleSet.easy],
      ['  15  ', sampleSet.easy],
      ['\t56\n', sampleSet.medium],
      ['112', sampleSet.hard],
      ['0015', sampleSet.easy],
    ]

    for (const [input, expected] of cases) {
      expect(matchMathAnswer(sampleSet, input)).toBe(expected)
    }
  })

  it('returns null for wrong, empty, whitespace, or non-integer inputs', () => {
    const invalidInputs = [
      '',
      '   ',
      '\t\n',
      '14',
      '999',
      '-15',
      'abc',
      '15a',
      '15.0',
      '15.5',
      '1e2',
      '+15',
      'NaN',
      'Infinity',
      '99999999999999999999999999',
    ]

    for (const input of invalidInputs) {
      expect(matchMathAnswer(sampleSet, input)).toBeNull()
    }
  })
})
