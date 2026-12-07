import { describe, expect, it } from 'vitest'
import { callbackReturnTo, defaultPlayerName, resolveReturnTo } from './auth'

const origin = 'https://build40for40.com'
const basePath = '/day26/'

describe('resolveReturnTo', () => {
  it('accepts same-origin paths under the app base path', () => {
    expect(resolveReturnTo('/day26/pub/#leaderboard', origin, basePath)).toBe(
      'https://build40for40.com/day26/pub/#leaderboard',
    )
    expect(resolveReturnTo('/day26/pub/?date=2026-12-07#leaderboard', origin, basePath)).toBe(
      'https://build40for40.com/day26/pub/?date=2026-12-07#leaderboard',
    )
    expect(resolveReturnTo('https://build40for40.com/day26/anal-friends/', origin, basePath)).toBe(
      'https://build40for40.com/day26/anal-friends/',
    )
  })

  it('rejects external origins, protocol-relative URLs, javascript URIs, and paths outside the app', () => {
    expect(resolveReturnTo('https://evil.example/day26/pub/', origin, basePath)).toBeNull()
    expect(resolveReturnTo('//evil.example/day26/pub/', origin, basePath)).toBeNull()
    expect(resolveReturnTo('javascript:alert(1)', origin, basePath)).toBeNull()
    expect(resolveReturnTo('/other-day/pub/', origin, basePath)).toBeNull()
    expect(resolveReturnTo('', origin, basePath)).toBeNull()
    expect(resolveReturnTo(null, origin, basePath)).toBeNull()
  })
})

describe('callbackReturnTo', () => {
  it('reads returnTo from the JSON state parameter that authkit-js serializes', () => {
    const state = JSON.stringify({ returnTo: '/day26/pub/#leaderboard' })
    const search = `?code=abc123&state=${encodeURIComponent(state)}`
    expect(callbackReturnTo(search, origin, basePath)).toBe(
      'https://build40for40.com/day26/pub/#leaderboard',
    )
  })

  it('falls back to a returnTo query param when state is absent or malformed', () => {
    expect(callbackReturnTo('?code=abc123&returnTo=%2Fday26%2Fpub%2F%23leaderboard', origin, basePath)).toBe(
      'https://build40for40.com/day26/pub/#leaderboard',
    )
    expect(callbackReturnTo('?code=abc123&state=not-json&returnTo=%2Fday26%2Fpub%2F', origin, basePath)).toBe(
      'https://build40for40.com/day26/pub/',
    )
  })

  it('returns null for missing or unsafe return targets', () => {
    const unsafe = JSON.stringify({ returnTo: 'https://evil.example/day26/pub/' })
    expect(callbackReturnTo(`?code=abc123&state=${encodeURIComponent(unsafe)}`, origin, basePath)).toBeNull()
    expect(callbackReturnTo('?code=abc123', origin, basePath)).toBeNull()
  })
})

describe('defaultPlayerName', () => {
  it('prefers saved name, then profile name, then Player', () => {
    expect(defaultPlayerName({ firstName: 'Ada', lastName: 'Lovelace' }, '  Sam  ')).toBe('Sam')
    expect(defaultPlayerName({ firstName: 'Ada', lastName: 'Lovelace' }, '   ')).toBe('Ada Lovelace')
    expect(defaultPlayerName({ firstName: null, lastName: null }, '')).toBe('Player')
    expect(defaultPlayerName(null, '')).toBe('Player')
  })
})
