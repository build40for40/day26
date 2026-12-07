import { workosClientId } from '@day26/shared'

export interface Auth {
  getUser(): { id: string } | null
  getAccessToken(): Promise<string>
  signIn(options?: { state?: string }): Promise<void>
}

const FAKE_SIGNED_IN = 'day26:fake-signed-in'
const page = () => new URL(`${import.meta.env.BASE_URL}flash/`, window.location.origin)

export const pubReturnState = JSON.stringify({ returnTo: 'pub' })
export const analFriendsReturnState = JSON.stringify({ returnTo: 'anal-friends' })

/** `pnpm fake` signs in without WorkOS. Production builds drop this branch. */
const fakeAuth: Auth = {
  getUser: () => (sessionStorage.getItem(FAKE_SIGNED_IN) ? { id: 'user_local' } : null),
  getAccessToken: async () => 'fake-token',
  signIn: async () => {
    sessionStorage.setItem(FAKE_SIGNED_IN, 'true')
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
        onRedirectCallback: () => window.history.replaceState(null, '', page().pathname),
      }),
    )
    .catch((error: unknown) => {
      auth = undefined
      throw error
    })
  return auth
}
