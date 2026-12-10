import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import CratesPage from './CratesPage.vue'

function evaluateExpression(expr: string): number {
  const normalized = expr
    .trim()
    .replace(/−/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')

  const match = /^(-?\d+)\s*([+\-*/])\s*(-?\d+)$/.exec(normalized)
  if (!match) {
    throw new Error(`Unable to parse expression: "${expr}"`)
  }
  const a = Number(match[1])
  const op = match[2]
  const b = Number(match[3])
  switch (op) {
    case '+':
      return a + b
    case '-':
      return a - b
    case '*':
      return a * b
    case '/':
      return a / b
    default:
      throw new Error(`Unknown operator: "${op}"`)
  }
}

function pressKey(key: string): void {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }))
}

async function typeAnswerAndSubmit(answer: string): Promise<void> {
  for (const ch of answer) {
    pressKey(ch)
  }
  pressKey('Enter')
  await nextTick()
}

describe('CratesPage', () => {
  let wrapper: VueWrapper | null = null

  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1)
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    vi.restoreAllMocks()
  })

  it('renders the lobby with bot count selector buttons (default 19 Bots)', () => {
    wrapper = mount(CratesPage)

    expect(wrapper.find('.lobby-title').text()).toBe('CRATES')
    expect(wrapper.find('.back-link').attributes('href')).toBe('/day26/')

    const botButtons = wrapper.findAll('.bot-option-btn')
    expect(botButtons).toHaveLength(3)
    expect(botButtons.map((b) => b.text())).toEqual([
      '5 Bots6P',
      '19 Bots20P',
      '39 Bots40P',
    ])

    // Default 19 Bots selected
    expect(botButtons[1]?.classes()).toContain('is-selected')
    expect(botButtons[1]?.attributes('aria-checked')).toBe('true')
  })

  it('starts a match when clicking Start Match', async () => {
    wrapper = mount(CratesPage)

    // Select 5 Bots (6P) and start
    const botButtons = wrapper.findAll('.bot-option-btn')
    await botButtons[0]!.trigger('click')
    expect(botButtons[0]!.classes()).toContain('is-selected')

    await wrapper.find('.start-match-btn').trigger('click')
    await nextTick()

    expect(wrapper.find('.lobby-shell').exists()).toBe(false)
    expect(wrapper.find('.arena-shell').exists()).toBe(true)
    expect(wrapper.find('.dockyard-canvas').exists()).toBe(true)
    expect(wrapper.find('.maths-panel').exists()).toBe(true)
    expect(wrapper.find('.shop-panel').exists()).toBe(true)
    expect(wrapper.find('.opponent-wall').exists()).toBe(true)
    // 5 bots + 1 human = 6 dockyards
    expect(wrapper.findAll('.opp-card')).toHaveLength(5)
  })

  it('awards points and refreshes problem when typing the Easy answer + Enter', async () => {
    wrapper = mount(CratesPage)
    await wrapper.find('.start-match-btn').trigger('click')
    await nextTick()

    const easyExprBefore = wrapper.find('.tier-easy .expression').text()
    const easyAnswer = evaluateExpression(easyExprBefore)

    expect(wrapper.find('.bank-value').text()).toBe('0')
    expect(wrapper.find('[data-testid="solved-count"]').text()).toBe('0')

    await typeAnswerAndSubmit(String(easyAnswer))

    expect(wrapper.find('.bank-value').text()).toBe('1')
    expect(wrapper.find('[data-testid="solved-count"]').text()).toBe('1')
    expect(wrapper.find('.tier-easy').classes()).toContain('is-solved')
    // Problem slot should remain populated with a valid expression
    const easyExprAfter = wrapper.find('.tier-easy .expression').text()
    expect(easyExprAfter.length).toBeGreaterThan(0)
  })

  it('triggers a 1s lockout when submitting a wrong answer', async () => {
    wrapper = mount(CratesPage)
    await wrapper.find('.start-match-btn').trigger('click')
    await nextTick()

    // 999999 is guaranteed not to match any Easy/Medium/Hard problem
    await typeAnswerAndSubmit('999999')

    expect(wrapper.find('.answer-terminal').classes()).toContain('is-locked')
    expect(wrapper.find('.locked-text').text()).toBe('LOCKED')
    expect(wrapper.find('.locked-timer').text()).toBe('1.0s')
    expect(wrapper.find('.bank-value').text()).toBe('0')
  })

  it('cycles target mode when pressing Tab', async () => {
    wrapper = mount(CratesPage)
    await wrapper.find('.start-match-btn').trigger('click')
    await nextTick()

    const activeTargetLabel = () => wrapper!.find('.target-pill.is-active').text()

    expect(activeTargetLabel()).toBe('Leader')

    pressKey('Tab')
    await nextTick()
    expect(activeTargetLabel()).toBe('Random')

    pressKey('Tab')
    await nextTick()
    expect(activeTargetLabel()).toBe('Attackers')

    pressKey('Tab')
    await nextTick()
    expect(activeTargetLabel()).toBe('Nearly Out')

    pressKey('Tab')
    await nextTick()
    expect(activeTargetLabel()).toBe('Leader')
  })
})
