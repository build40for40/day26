import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import App from './App.vue'

describe('Anal Friends', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('shows today\'s dinner and a way into the receipt', () => {
    const page = mount(App)
    expect(page.text()).toContain('Anal Friends')
    expect(page.text()).toContain('How bills work here')
    expect(page.text()).toContain('Open the receipt')
    expect(page.find('a').attributes('href')).toBe('/')
  })

  it('opens the receipt and groups friends by what they owe', async () => {
    const page = mount(App)
    await page.get('button').trigger('click')
    expect(page.text()).toContain('Subtotal')
    expect(page.text()).toContain('Total')
    expect(page.findAll('input').length).toBeGreaterThanOrEqual(2)
    expect(page.findAll('input').length).toBeLessThanOrEqual(4)
  })
})
