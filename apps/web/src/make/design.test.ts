import { describe, expect, it, vi } from 'vitest'
import { createQuestion, decodeDesign, encodeDesign, makeQuestion, maths, startingIngredients, type Design } from './design'

describe('maths maker questions', () => {
  it('keeps each activity within the chosen range and offers the correct answer', () => {
    const random = vi.spyOn(Math, 'random')
    try {
      for (const range of [5, 10] as const) {
        for (const mode of Object.keys(maths) as (keyof typeof maths)[]) {
          for (const sample of [0, 0.125, 0.5, 0.875, 0.999]) {
            random.mockReturnValue(sample)
            const question = makeQuestion(mode, range)
            expect(new Set(question.choices).size).toBe(3)
            expect(question.choices).toContain(question.answer)
            expect(question.first).toBeGreaterThanOrEqual(0)
            expect(question.first).toBeLessThanOrEqual(mode === 'spot' ? 5 : range)
            expect(question.choices.every((number) => number >= 0 && number <= range)).toBe(true)
            if (mode === 'make') expect(question.first + question.answer).toBe(range)
            if (mode === 'add') expect(question.answer).toBe(question.first + question.second)
            if (mode === 'subtract') expect(question.answer).toBe(question.first - question.second)
            if (mode === 'compare') expect(question.answer).toBe(question.first > question.second ? 0 : question.first === question.second ? 1 : 2)
            expect(makeQuestion(mode, range, question.key).key).not.toBe(question.key)
          }
        }
      }
    } finally {
      random.mockRestore()
    }
  })
})

it('uses a child’s first question and keeps the ingredients in range', () => {
  const design: Design = {
    world: 'jungle', hero: 'frog', object: 'apples', maths: 'add',
    name: '', range: 5, reward: 'party', questions: { add: { first: 3, second: 2 }, make: { first: 7, second: 0 } },
  }
  const question = createQuestion('add', 5, startingIngredients(design))
  expect(question).toMatchObject({ first: 3, second: 2, answer: 5 })
  const frame = { ...design, maths: 'make' as const, range: 10 as const }
  expect(createQuestion('make', 10, startingIngredients(frame))).toMatchObject({ first: 7, answer: 3 })
  expect(startingIngredients({ ...frame, range: 5 }).first).toBe(5)
  expect(createQuestion('add', 5, { first: 0, second: 0 }).choices).toContain(0)
})

it('shares the chosen game and starting numbers, without other drafts', () => {
  const design: Design = {
    world: 'sea', hero: 'dragon', object: 'shells', maths: 'make', range: 10,
    reward: 'rocket', name: 'Dragon’s Shells 🐚',
    questions: { make: { first: 7, second: 0 }, add: { first: 2, second: 1 } },
  }
  const encoded = encodeDesign(design)
  expect(decodeDesign('#' + encoded)).toEqual({ ...design, questions: { make: { first: 7, second: 0 } } })
  expect(decodeDesign(encoded.replace('first=7', 'first=99'))).toBeNull()
  expect(decodeDesign(encoded.replace('hero=dragon', 'hero=constructor'))).toBeNull()
})
