import { mount } from '@vue/test-utils'
import { londonDate } from '@day26/shared'
import { nextTick } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import FlashPage from './FlashPage.vue'
import { loadAttempt, saveAttempt } from './storage'

beforeEach(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

it('opens practice from the hub, then saves an attempt only when the daily game starts', async () => {
  window.history.replaceState(null, '', '/flash/?practice=1')
  const page = mount(FlashPage)
  await nextTick()
  expect(page.text()).toContain('Practice round')
  expect(page.get('.hold').text()).toBe('Hold to peek')
  await page.get('.hold').trigger('pointerdown')
  const operands = page.findAll('.number-card').map((card) => Number(card.text()))
  await page.get('.hold').trigger('pointerup')
  expect(page.findAll('.number-card').map((card) => card.text())).toEqual(['', ''])
  await page.get('#answer').setValue(String(operands[0]! + operands[1]!))
  await page.get('form').trigger('submit')
  expect(page.text()).toContain('That’s right')
  expect(loadAttempt(londonDate())).toBeNull()

  const start = page.findAll('button').find((button) => button.text() === 'Start daily game')
  await start!.trigger('click')
  expect(page.text()).toContain('Round 1 of 5')
  expect(loadAttempt(londonDate())).toEqual({ status: 'started' })
  expect(window.location.search).toBe('')
  page.unmount()
})

it('does not replace an existing daily score when practising', async () => {
  const saved = { status: 'done', correct: 5, totalMs: 12000, posted: true } as const
  saveAttempt(londonDate(), saved)
  window.history.replaceState(null, '', '/flash/?practice=1')
  const page = mount(FlashPage)
  await nextTick()
  await page.get('.hold').trigger('pointerdown')
  await page.get('.hold').trigger('pointerup')
  await page.get('#answer').setValue('0')
  await page.get('form').trigger('submit')
  expect(page.text()).toContain('A whisker off')
  expect(page.text()).not.toContain('Start daily game')
  expect(loadAttempt(londonDate())).toEqual(saved)
  page.unmount()
})
