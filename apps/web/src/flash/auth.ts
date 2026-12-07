import { cleanName, workosClientId } from '@day26/shared'

export interface AuthUser {
  id: string
  firstName?: string | null
  lastName?: string | null
}

export interface Auth {
  getUser(): AuthUser | null
  getAccessToken(): Promise<string>
  signIn(options?: { state?: Record<string, unknown> }): Promise<void>
}

/** Picks a leaderboard display name for automatic score submission without ever using email. */
export function defaultPlayerName(user: Pick<AuthUser, 'firstName' | 'lastName'> | null, storedName: string): string {
  const saved = cleanName(storedName)
  if (saved) return saved
  const fromProfile = cleanName([user?.firstName, user?.lastName].filter(Boolean).join(' '))
  return fromProfile || 'Player'
}

const FAKE_SIGNED_IN = 'day26:fake-signed-in'
const page = () => new URL(`${import.meta.env.BASE_URL}flash/`, window.location.origin)

/** Validates a post-sign-in return URL so redirects stay on this app's origin and base path. */
export function resolveReturnTo(
  raw: unknown,
  origin = window.location.origin,
  basePath = import.meta.env.BASE_URL,
): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  try {
    const url = new URL(raw, origin)
    if (url.origin !== origin || !url.pathname.startsWith(basePath)) return null
    return url.href
  } catch {
    return null
  }
}

/** Extracts a safe return URL from an OAuth callback's query string (`state.returnTo` or `?returnTo=`). */
export function callbackReturnTo(
  search: string,
  origin = window.location.origin,
  basePath = import.meta.env.BASE_URL,
): string | null {
  const params = new URLSearchParams(search)
  const rawState = params.get('state')
  if (rawState) {
    try {
      const parsed: unknown = JSON.parse(rawState)
      if (parsed && typeof parsed === 'object' && 'returnTo' in parsed) {
        const target = resolveReturnTo((parsed as { returnTo?: unknown }).returnTo, origin, basePath)
        if (target) return target
      }
    } catch {
      // Ignore malformed state parameter.
    }
  }
  return resolveReturnTo(params.get('returnTo'), origin, basePath)
}

/** Current page path + query (plus an optional hash like `#leaderboard`) to pass as `state.returnTo`. */
export function returnToCurrentPage(hash = ''): string {
  return `${window.location.pathname}${window.location.search}${hash}`
}

/** `pnpm fake` signs in without WorkOS. Production builds drop this branch. */
const fakeAuth: Auth = {
  getUser: () => (sessionStorage.getItem(FAKE_SIGNED_IN) ? { id: 'user_local', firstName: 'Player' } : null),
  getAccessToken: async () => 'fake-token',
  signIn: async (options) => {
    sessionStorage.setItem(FAKE_SIGNED_IN, 'true')
    const target = resolveReturnTo(options?.state?.returnTo)
    if (target) {
      const url = new URL(target)
      if (url.pathname === window.location.pathname && url.search === window.location.search) {
        window.history.replaceState(null, '', url.href)
        window.location.reload()
        return
      }
      window.location.assign(url.href)
      return
    }
    window.location.reload()
  },
}

let auth: Promise<Auth> | undefined

/** WorkOS AuthKit, loaded only when a player has a score to post, so playing needs no account or extra download. */
export function getAuth(): Promise<Auth> {
  if (import.meta.env.MODE === 'fake') return (auth ??= Promise.resolve(fakeAuth))

  auth ??= import('@workos-inc/authkit-js')
    .then(({ createClient }) =>
      createClient(workosClientId(window.location.hostname), {
        redirectUri: page().href,
        // Without a custom auth domain the refresh cookie on api.workos.com is third-party and blocked, so keep the refresh token in localStorage.
        devMode: true,
        onRedirectCallback: ({ state }) => {
          const target = resolveReturnTo(state?.returnTo)
          if (target && new URL(target).pathname === window.location.pathname) {
            window.history.replaceState(null, '', target)
            return
          }
          window.history.replaceState(null, '', page().pathname)
        },
      }),
    )
    .catch((error: unknown) => {
      auth = undefined
      throw error
    })
  return auth
}
