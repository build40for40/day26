import { flushPromises, mount } from '@vue/test-utils'
import { buildFlashGame, londonDate, ROUNDS, type FlashRound } from '@day26/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const authMocks = vi.hoisted(() => ({
  user: null as { id: string; firstName?: string | null; lastName?: string | null } | null,
  signIn: vi.fn(async () => {}),
  getAccessToken: vi.fn(async () => 'token-123'),
}))

const apiMocks = vi.hoisted(() => ({
  fetchLeaderboard: vi.fn(async () => [] as { name: string; totalMs: number }[]),
  postScore: vi.fn(async () => 'created' as const),
}))

vi.mock('./auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./auth')>()
  return {
    ...actual,
    getAuth: vi.fn(async () => ({
      getUser: () => authMocks.user,
      getAccessToken: authMocks.getAccessToken,
      signIn: authMocks.signIn,
    })),
  }
})

vi.mock('./api', () => ({
  fetchLeaderboard: apiMocks.fetchLeaderboard,
  postScore: apiMocks.postScore,
}))

import FlashPage from './FlashPage.vue'
import { loadAttempt, saveAttempt } from './storage'

async function playAllRounds(page: ReturnType<typeof mount>, rounds?: FlashRound[]): Promise<Array<[number, number]>> {
  const seenPairs: Array<[number, number]> = []
  let now = 10_000
  const perfSpy = vi.spyOn(performance, 'now').mockImplementation(() => now)
  try {
    for (let i = 0; i < ROUNDS; i++) {
      now += 1000
      await page.get('.hold').trigger('pointerdown')
      const [a, b] = page.findAll('.number-card').map((card) => Number(card.text()))
      seenPairs.push([a!, b!])
      now += 1000
      await page.get('.hold').trigger('pointerup')
      now += 1000
      const answer = rounds ? rounds[i]!.answer : 0
      await page.get('#answer').setValue(String(answer))
      await page.get('form').trigger('submit')
    }
  } finally {
    perfSpy.mockRestore()
  }
  return seenPairs
}

describe('FlashPage daily + replay + auto-submit flow', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    })
    authMocks.user = null
    authMocks.signIn.mockClear()
    authMocks.getAccessToken.mockClear()
    apiMocks.fetchLeaderboard.mockClear()
    apiMocks.postScore.mockClear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    window.history.replaceState(null, '', '/')
  })

  it('gives signed-out players today’s set puzzle once and requires sign-in on Play again', async () => {
    const today = londonDate()
    const dailyRounds = buildFlashGame(today)
    const page = mount(FlashPage)
    await flushPromises()

    const start = page.findAll('button').find((button) => button.text() === 'Start daily game')
    await start!.trigger('click')
    const seen = await playAllRounds(page, dailyRounds)
    await flushPromises()

    expect(seen).toEqual(dailyRounds.map((r) => [r.a, r.b]))
    expect(apiMocks.postScore).not.toHaveBeenCalled()
    expect(loadAttempt(today)?.status).toBe('done')
    expect(loadAttempt(today)?.posted).toBeUndefined()

    const playAgainBtn = page.findAll('button').find((button) => button.text() === 'Play again')
    expect(playAgainBtn).toBeDefined()
    await playAgainBtn!.trigger('click')
    await flushPromises()

    expect(authMocks.signIn).toHaveBeenCalledTimes(1)
    expect(page.text()).not.toContain('Replay · Round 1')
    page.unmount()
  })

  it('auto-submits a signed-in player’s first daily puzzle and lets them replay random puzzles without overwriting daily state', async () => {
    const today = londonDate()
    const dailyRounds = buildFlashGame(today)
    authMocks.user = { id: 'user_1', firstName: 'Ada', lastName: 'Lovelace' }

    const page = mount(FlashPage)
    await flushPromises()

    // First play of the day is still today's set puzzle even when already signed in.
    const start = page.findAll('button').find((button) => button.text() === 'Start daily game')
    await start!.trigger('click')
    const seenDaily = await playAllRounds(page, dailyRounds)
    await flushPromises()

    expect(seenDaily).toEqual(dailyRounds.map((r) => [r.a, r.b]))
    expect(apiMocks.postScore).toHaveBeenCalledTimes(1)
    expect(apiMocks.postScore).toHaveBeenCalledWith(
      expect.objectContaining({
        date: today,
        name: 'Ada Lovelace',
        answers: dailyRounds.map((r) => r.answer),
      }),
      'token-123',
    )
    const savedDaily = loadAttempt(today)
    expect(savedDaily?.posted).toBe(true)

    // Clicking Play again starts a random replay game.
    const playAgainBtn = page.findAll('button').find((button) => button.text() === 'Play again')
    await playAgainBtn!.trigger('click')
    await flushPromises()
    expect(page.text()).toContain('Replay · Round 1 of 5')

    const seenReplay1 = await playAllRounds(page)
    await flushPromises()
    expect(seenReplay1).not.toEqual(seenDaily)
    expect(page.text()).toContain("Random replay · doesn't affect today's leaderboard.")
    expect(apiMocks.postScore).toHaveBeenCalledTimes(1)
    expect(loadAttempt(today)).toEqual(savedDaily)

    // Can keep clicking Play again for another random puzzle.
    const playAgainReplay = page.findAll('button').find((button) => button.text() === 'Play again')
    await playAgainReplay!.trigger('click')
    await flushPromises()
    expect(page.text()).toContain('Replay · Round 1 of 5')
    page.unmount()
  })

  it('auto-submits a previously completed signed-out daily score once the player signs in', async () => {
    const today = londonDate()
    const dailyRounds = buildFlashGame(today)
    saveAttempt(today, {
      status: 'done',
      totalMs: 12000,
      holdMs: 4000,
      correct: ROUNDS,
      answers: dailyRounds.map((r) => r.answer),
    })
    authMocks.user = { id: 'user_2', firstName: 'Grace' }

    const page = mount(FlashPage)
    await flushPromises()

    expect(apiMocks.postScore).toHaveBeenCalledTimes(1)
    expect(apiMocks.postScore).toHaveBeenCalledWith(
      {
        date: today,
        name: 'Grace',
        totalMs: 12000,
        answers: dailyRounds.map((r) => r.answer),
      },
      'token-123',
    )
    expect(loadAttempt(today)?.posted).toBe(true)
    expect(page.text()).toContain('Your score is on the leaderboard.')

    const playAgainBtn = page.findAll('button').find((button) => button.text() === 'Play again')
    await playAgainBtn!.trigger('click')
    await flushPromises()
    expect(page.text()).toContain('Replay · Round 1 of 5')
    page.unmount()
  })
})
