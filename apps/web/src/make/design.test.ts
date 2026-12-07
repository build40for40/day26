import { describe, expect, it, vi } from 'vitest'
import { makeQuestion, maths } from './design'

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
