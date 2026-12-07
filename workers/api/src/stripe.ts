/** Just the Checkout Session fields the archive reads. */
export interface CheckoutSession {
  id: string
  url: string | null
  payment_status: string
  client_reference_id: string | null
  metadata: Record<string, string> | null
  amount_total: number | null
  livemode: boolean
}

const STRIPE_VERSION = '2026-10-28.endive'

/** Flattens `{ a: { b: 1 } }` into Stripe's form fields, `a[b]=1`. */
function form(body: Record<string, unknown>, prefix = '', out = new URLSearchParams()): URLSearchParams {
  for (const [key, value] of Object.entries(body)) {
    if (value === undefined) continue
    const name = prefix ? `${prefix}[${key}]` : key
    if (value !== null && typeof value === 'object') form(value as Record<string, unknown>, name, out)
    else out.append(name, String(value))
  }
  return out
}

/** A tiny Stripe client over fetch, so the Worker needs no SDK. `fetcher` is swapped in tests. */
export function stripeClient(secretKey: string, fetcher: typeof fetch = fetch) {
  async function call<T>(path: string, body?: Record<string, unknown>): Promise<T> {
    const response = await fetcher(`https://api.stripe.com/v1/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${secretKey}`, 'Stripe-Version': STRIPE_VERSION },
      body: body ? form(body) : undefined,
    })
    if (!response.ok) throw new Error(`Stripe answered ${response.status}`)
    return (await response.json()) as T
  }
  return {
    createCheckout: (body: Record<string, unknown>) => call<CheckoutSession>('checkout/sessions', body),
    readCheckout: (id: string) => call<CheckoutSession>(`checkout/sessions/${encodeURIComponent(id)}`),
  }
}
