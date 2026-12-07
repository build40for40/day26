import { defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildPubSchedule, formatPounds, londonDate, pubOrderTotal } from '@day26/shared'

const authMock = vi.hoisted(() => ({
  user: null as { id: string } | null,
  token: 'test-token',
  signIn: vi.fn(async () => {}),
}))

vi.mock('../flash/auth', () => ({
  getAuth: vi.fn(async () => ({
    getUser: () => authMock.user,
    getAccessToken: async () => authMock.token,
    signIn: authMock.signIn,
  })),
  returnToCurrentPage: (hash = '') => `${window.location.pathname}${window.location.search}${hash}`,
}))

import PubPage from './PubPage.vue'
import TillKeypad from './TillKeypad.vue'
import { currentPubStreak, loadPubDay, loadPubStats, recordPubResult, savePubDay } from './storage'

function createMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear() {
      store.clear()
    },
    getItem(key: string) {
      return store.get(key) ?? null
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key: string) {
      store.delete(key)
    },
    setItem(key: string, value: string) {
      store.set(key, String(value))
    },
  }
}

const StubPubScene = defineComponent({
  name: 'PubScene',
  props: {
    state: { type: Object, required: true },
  },
  emits: ['select-customer'],
  template: '<div class="pub-scene-stub" />',
})

const KeypadHost = defineComponent({
  components: { TillKeypad },
  props: { disabled: { type: Boolean, default: false } },
  emits: ['serve'],
  setup(_, { emit }) {
    const entry = ref('')
    const onServe = (pence: number) => emit('serve', pence)
    return { entry, onServe }
  },
  template: '<TillKeypad v-model="entry" :disabled="disabled" @serve="onServe" />',
})

describe('pub storage', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('saves and loads daily state', () => {
    expect(loadPubDay('2026-12-07')).toBeNull()
    savePubDay('2026-12-07', {
      started: true,
      done: false,
      takingsPence: 1200,
      ordersPence: 1000,
      tipsPence: 200,
      ordersServed: 2,
      elapsedMs: 12_500,
    })
    expect(loadPubDay('2026-12-07')).toEqual({
      started: true,
      done: false,
      takingsPence: 1200,
      ordersPence: 1000,
      tipsPence: 200,
      ordersServed: 2,
      elapsedMs: 12_500,
    })
  })

  it('tracks personal best and consecutive daily streaks without double-counting the same day', () => {
    const s1 = recordPubResult('2026-12-07', { takingsPence: 9500, ordersServed: 12 })
    expect(s1.played).toBe(1)
    expect(s1.streak).toBe(1)
    expect(s1.bestTakingsPence).toBe(9500)

    // Recording the same day again must not increment played or streak.
    const s1Again = recordPubResult('2026-12-07', { takingsPence: 9800, ordersServed: 13 })
    expect(s1Again.played).toBe(1)
    expect(s1Again.streak).toBe(1)
    expect(s1Again.bestTakingsPence).toBe(9800)

    // Consecutive day extends streak.
    const s2 = recordPubResult('2026-12-08', { takingsPence: 14_200, ordersServed: 18 })
    expect(s2.played).toBe(2)
    expect(s2.streak).toBe(2)
    expect(s2.bestStreak).toBe(2)
    expect(s2.bestTakingsPence).toBe(14_200)
    expect(currentPubStreak(s2, '2026-12-08')).toBe(2)
    expect(currentPubStreak(s2, '2026-12-09')).toBe(2)
    expect(currentPubStreak(s2, '2026-12-10')).toBe(0)

    // Skipping a day resets current streak while keeping bestStreak.
    const s3 = recordPubResult('2026-12-10', { takingsPence: 6000, ordersServed: 8 })
    expect(s3.played).toBe(3)
    expect(s3.streak).toBe(1)
    expect(s3.bestStreak).toBe(2)
    expect(s3.bestTakingsPence).toBe(14_200)
  })

  it('tolerates corrupt JSON in localStorage', () => {
    localStorage.setItem('day26:pub:2026-12-07', '{not valid json')
    expect(loadPubDay('2026-12-07')).toBeNull()
    localStorage.setItem('day26:pub:stats', 'broken')
    expect(loadPubStats()).toEqual({
      played: 0,
      bestTakingsPence: 0,
      bestOrdersServed: 0,
      streak: 0,
      bestStreak: 0,
    })
  })
})

describe('TillKeypad', () => {
  it('enters digits right to left as pence, supports delete and clear, and emits serve', async () => {
    const wrapper = mount(KeypadHost)

    const clickKey = async (label: string) => {
      const btn = wrapper.findAll('button').find((b) => b.text() === label)
      expect(btn, `button ${label}`).toBeTruthy()
      await btn!.trigger('click')
    }

    await clickKey('1')
    await clickKey('2')
    await clickKey('7')
    await clickKey('0')
    expect(wrapper.find('output').text()).toBe('£12.70')

    await clickKey('⌫')
    expect(wrapper.find('output').text()).toBe('£1.27')

    await clickKey('0')
    expect(wrapper.find('output').text()).toBe('£12.70')

    await clickKey('Serve')
    expect(wrapper.emitted('serve')).toEqual([[1270]])

    await clickKey('C')
    expect(wrapper.find('output').text()).toBe('£0.00')
    wrapper.unmount()
  })

  it('appends two zeros with the .00 button without exceeding max digits or adding leading zeros', async () => {
    const wrapper = mount(KeypadHost)

    const clickKey = async (label: string) => {
      const btn = wrapper.findAll('button').find((b) => b.text() === label)
      expect(btn, `button ${label}`).toBeTruthy()
      await btn!.trigger('click')
    }

    // Empty input stays £0.00
    await clickKey('.00')
    expect(wrapper.find('output').text()).toBe('£0.00')

    // Whole pounds entry: 1, 1, .00 -> £11.00
    await clickKey('1')
    await clickKey('1')
    await clickKey('.00')
    expect(wrapper.find('output').text()).toBe('£11.00')

    // Exceeding MAX_DIGITS (5) is ignored
    await clickKey('.00')
    expect(wrapper.find('output').text()).toBe('£11.00')

    await clickKey('Serve')
    expect(wrapper.emitted('serve')).toEqual([[1100]])

    wrapper.unmount()
  })

  it('supports physical keyboard digits, Backspace, Escape/C and Enter', async () => {
    const wrapper = mount(KeypadHost)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '5' }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '5' }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '0' }))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('output').text()).toBe('£5.50')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('serve')).toEqual([[550]])

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace' }))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('output').text()).toBe('£0.55')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('output').text()).toBe('£0.00')

    wrapper.unmount()
  })

  it('ignores keyboard input when disabled', async () => {
    const wrapper = mount(KeypadHost, { props: { disabled: true } })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '9' }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('output').text()).toBe('£0.00')
    expect(wrapper.emitted('serve')).toBeUndefined()
    wrapper.unmount()
  })
})

describe('PubPage', () => {
  let rafQueue: Array<(t: number) => void> = []
  let hiddenValue = false

  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage())
    authMock.user = null
    authMock.signIn.mockClear()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        if (init?.method === 'POST') {
          return new Response(JSON.stringify({ ok: true }), { status: 201 })
        }
        return new Response(JSON.stringify({ date: '2026-12-07', scores: [] }), { status: 200 })
      }),
    )
    rafQueue = []
    hiddenValue = false
    window.history.replaceState({}, '', '/day26/pub/?date=2026-12-07')

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb)
      return rafQueue.length
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => hiddenValue,
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    window.history.replaceState({}, '', '/day26/pub/')
  })

  function flushFrames(count: number, stepMs = 100) {
    let ts = 1000
    for (let i = 0; i < count; i++) {
      const batch = rafQueue.splice(0, rafQueue.length)
      for (const cb of batch) cb(ts)
      ts += stepMs
    }
  }

  it('starts a shift, handles wrong and right totals, and persists daily progress', async () => {
    const schedule = buildPubSchedule('2026-12-07', 5)
    const firstTotal = pubOrderTotal(schedule[0]!.order)

    const wrapper = mount(PubPage, {
      global: { stubs: { PubScene: StubPubScene } },
    })

    // Ready intro screen with no mid-sentence dashes.
    expect(wrapper.text()).toContain('Start shift')
    expect(wrapper.text()).not.toMatch(/[—–]| - /)

    await wrapper.find('.start-btn').trigger('click')
    expect(loadPubDay('2026-12-07')?.started).toBe(true)
    expect(loadPubDay('2026-12-07')?.done).toBe(false)
    expect(wrapper.findAll('.ticket')).toHaveLength(1)

    // Wrong total clears keypad and leaves order open.
    for (const ch of String(firstTotal + 10)) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ch }))
    }
    await wrapper.vm.$nextTick()
    expect(wrapper.find('output').text()).toBe(formatPounds(firstTotal + 10))

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.feedback').classes()).toContain('bad')
    expect(wrapper.find('output').text()).toBe('£0.00')
    expect(wrapper.findAll('.ticket')).toHaveLength(1)

    // Correct total serves order and updates takings & localStorage.
    for (const ch of String(firstTotal)) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ch }))
    }
    await wrapper.vm.$nextTick()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.feedback').classes()).toContain('good')
    expect(wrapper.findAll('.ticket')).toHaveLength(0)
    const saved = loadPubDay('2026-12-07')
    expect(saved?.ordersServed).toBe(1)
    expect(saved?.ordersPence).toBe(firstTotal)
    expect(saved?.takingsPence).toBeGreaterThanOrEqual(firstTotal)
    expect(wrapper.find('.takings').text()).toBe(formatPounds(saved!.takingsPence))

    wrapper.unmount()
  })

  it('selects another customer via PubScene @select-customer and pauses when tab hides', async () => {
    const wrapper = mount(PubPage, {
      global: { stubs: { PubScene: StubPubScene } },
    })

    await wrapper.find('.start-btn').trigger('click')
    // Advance past 2500ms so customer #2 arrives.
    flushFrames(30, 100)
    await wrapper.vm.$nextTick()

    const tickets = wrapper.findAll('.ticket')
    expect(tickets.length).toBeGreaterThanOrEqual(2)
    expect(tickets[0]!.classes()).toContain('selected')

    // Emit select-customer(2) from PubScene stub.
    wrapper.findComponent(StubPubScene).vm.$emit('select-customer', 2)
    await wrapper.vm.$nextTick()
    const updatedTickets = wrapper.findAll('.ticket')
    expect(updatedTickets[1]!.classes()).toContain('selected')

    // Hide document -> shift pauses.
    hiddenValue = true
    document.dispatchEvent(new Event('visibilitychange'))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.paused-banner').exists()).toBe(true)

    // Show document -> shift resumes.
    hiddenValue = false
    document.dispatchEvent(new Event('visibilitychange'))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.paused-banner').exists()).toBe(false)

    wrapper.unmount()
  })

  it('ends the shift when an 11th customer arrives and renders the results card', async () => {
    const wrapper = mount(PubPage, {
      global: { stubs: { PubScene: StubPubScene } },
    })

    await wrapper.find('.start-btn').trigger('click')
    // Advance enough frames without serving until queue overflows (>10 open orders).
    flushFrames(700, 100)
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('The pub is rammed!')
    expect(wrapper.text()).toContain('Copy score')
    expect(wrapper.text()).not.toMatch(/[—–]| - /)
    expect(loadPubDay('2026-12-07')?.done).toBe(true)
    expect(loadPubStats().played).toBe(1)

    wrapper.unmount()
  })

  it('lands on the shift summary card if reloaded mid shift and records stats once', () => {
    const today = londonDate()
    window.history.replaceState({}, '', `/day26/pub/?date=${today}`)

    savePubDay(today, {
      started: true,
      done: false,
      takingsPence: 4520,
      ordersPence: 4100,
      tipsPence: 420,
      ordersServed: 5,
      elapsedMs: 42_000,
    })

    const wrapper = mount(PubPage, {
      global: { stubs: { PubScene: StubPubScene } },
    })

    expect(wrapper.text()).toContain('Walked out mid shift!')
    expect(wrapper.text()).toContain('£45.20')
    expect(wrapper.text()).toContain('Copy score')
    expect(wrapper.text()).not.toMatch(/[—–]| - /)

    const saved = loadPubDay(today)
    expect(saved?.done).toBe(true)
    expect(saved?.abandoned).toBe(true)
    expect(saved?.recorded).toBe(true)
    expect(loadPubStats().played).toBe(1)

    wrapper.unmount()

    // Second reload must not double-count played.
    const wrapper2 = mount(PubPage, {
      global: { stubs: { PubScene: StubPubScene } },
    })
    expect(loadPubStats().played).toBe(1)
    wrapper2.unmount()
  })

  it('requires sign-in for Play again when signed out, and auto-submits daily score once signed in', async () => {
    const fetchMock = vi.mocked(fetch)
    const wrapper = mount(PubPage, {
      global: { stubs: { PubScene: StubPubScene } },
    })

    await wrapper.find('.start-btn').trigger('click')
    flushFrames(700, 100)
    await flushPromises()

    // Signed-out player sees Play again, clicking it initiates sign-in instead of replaying.
    const playAgainBtn = wrapper.find('.play-again-btn')
    expect(playAgainBtn.exists()).toBe(true)
    expect(playAgainBtn.text()).toBe('Play again')
    await playAgainBtn.trigger('click')
    await flushPromises()
    expect(authMock.signIn).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('The pub is rammed!')
    wrapper.unmount()

    // Returning after sign-in automatically submits today's daily score and unlocks Play again.
    authMock.user = { id: 'user_123' }
    const wrapperSignedIn = mount(PubPage, {
      global: { stubs: { PubScene: StubPubScene } },
    })
    await flushPromises()

    const postCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
    expect(postCall).toBeTruthy()
    expect(String(postCall![0])).toContain('/api/pub/scores')
    expect(loadPubDay('2026-12-07')?.posted).toBe(true)
    expect(wrapperSignedIn.text()).toContain('Your score is on the board.')
    wrapperSignedIn.unmount()
  })

  it('gives signed-in players today’s daily puzzle first, auto-submits, and lets them Play again repeatedly', async () => {
    authMock.user = { id: 'user_456' }
    const fetchMock = vi.mocked(fetch)
    const schedule = buildPubSchedule('2026-12-07', 2)
    const expectedFirstTotal = pubOrderTotal(schedule[0]!.order)

    const wrapper = mount(PubPage, {
      global: { stubs: { PubScene: StubPubScene } },
    })

    // First play of the day is today's set daily puzzle even when already signed in.
    await wrapper.find('.start-btn').trigger('click')
    for (const ch of String(expectedFirstTotal)) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ch }))
    }
    await wrapper.vm.$nextTick()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.feedback').classes()).toContain('good')

    // Finish today's daily shift -> score is automatically submitted without manual action.
    flushFrames(700, 100)
    await flushPromises()

    const dailySnapshot = loadPubDay('2026-12-07')
    expect(dailySnapshot?.done).toBe(true)
    expect(dailySnapshot?.posted).toBe(true)
    expect(dailySnapshot?.ordersServed).toBe(1)
    const postCallsAfterDaily = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')
    expect(postCallsAfterDaily).toHaveLength(1)

    // Clicking Play again starts a random replay shift without overwriting today's daily record.
    await wrapper.find('.play-again-btn').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.ticket')).toHaveLength(1)
    expect(authMock.signIn).not.toHaveBeenCalled()

    // Finish the replay shift -> daily localStorage record stays untouched and no second POST fires.
    flushFrames(700, 100)
    await flushPromises()
    expect(wrapper.text()).toContain('Bonus shift')
    expect(loadPubDay('2026-12-07')).toEqual(dailySnapshot)
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1)

    // Can click Play again a second time to keep playing random shifts.
    await wrapper.find('.play-again-btn').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.ticket')).toHaveLength(1)

    wrapper.unmount()
  })
})
