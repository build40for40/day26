<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { archiveDates, dinnerNumber, gameLabel, ROUNDS_PER_GAME } from '@day26/shared'
import { getAuth, returnToCurrentPage } from '../flash/auth'
import { addUnlocks, loadDay, loadUnlocks } from './storage'

/**
 * One button on the score screen: £1 buys the next game you haven't played, newest first, from every
 * earlier day and then 100 bonus games from before launch. Buying needs a sign-in, so a game you paid
 * for follows you to another phone. A paid game you haven't finished comes first, for free.
 */
const props = defineProps<{ today: string; current: string }>()

const api = `${import.meta.env.BASE_URL}api/anal-friends/archive`
const page = `${import.meta.env.BASE_URL}anal-friends/`
const unlocked = ref(new Set(loadUnlocks()))
const signedIn = ref<boolean | null>(null)
const busy = ref('')
const error = ref('')

// Newest first: yesterday, the day before, then Bonus 1, 2, 3...
const dates = archiveDates(props.today)
const finished = (date: string) => (loadDay(date)?.results.length ?? 0) >= ROUNDS_PER_GAME
const playedCount = computed(() => dates.filter(finished).length)
/** Already paid for (or started) but not finished: play that before buying another. */
const owed = computed(() => dates.find((d) => d !== props.current && !finished(d) && (unlocked.value.has(d) || loadDay(d))))
/** What £1 buys next. */
const next = computed(() => dates.find((d) => !finished(d) && !unlocked.value.has(d) && !loadDay(d)))
const label = (date: string) => gameLabel(dinnerNumber(date))

async function token() {
  return (await getAuth()).getAccessToken()
}

onMounted(async () => {
  try {
    const auth = await getAuth()
    signedIn.value = auth.getUser() !== null
    if (!signedIn.value) return
    const res = await fetch(`${api}/unlocks`, { headers: { Authorization: `Bearer ${await token()}` } })
    if (res.ok) unlocked.value = new Set(addUnlocks(((await res.json()) as { dates: string[] }).dates))
  } catch {
    signedIn.value ??= false
  }
})

async function buy() {
  const date = next.value
  if (busy.value || !date) return
  error.value = ''
  busy.value = date
  try {
    const auth = await getAuth()
    if (!auth.getUser()) {
      await auth.signIn({ state: { returnTo: returnToCurrentPage() } })
      return
    }
    const res = await fetch(`${api}/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
      body: JSON.stringify({ date }),
    })
    const body = (await res.json().catch(() => null)) as { url?: string; unlocked?: boolean; error?: string } | null
    if (res.ok && body?.unlocked) {
      unlocked.value = new Set(addUnlocks([date]))
      location.assign(`${page}?play=${date}`)
    } else if (res.ok && body?.url) location.assign(body.url)
    else throw new Error(body?.error ?? 'Couldn’t open the checkout. Try again.')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Couldn’t open the checkout. Try again.'
    busy.value = ''
  }
}
</script>

<template>
  <section class="card archive">
    <h2>Want another go?</h2>
    <a v-if="owed" class="go" :href="`${page}?play=${owed}`">Carry on with {{ label(owed) }}</a>
    <template v-else-if="next">
      <p>One game a day is free. After that it’s £1 a game, from yesterday back through 100 bonus games.</p>
      <p v-if="signedIn === false" class="muted">You’ll sign in first, so what you buy works on any phone.</p>
      <button class="go" type="button" :disabled="!!busy" @click="buy">{{ busy ? 'Opening checkout…' : 'Play another, £1' }}</button>
    </template>
    <p v-else>You’ve played the lot. Come back at midnight for new bills.</p>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <p v-if="playedCount" class="muted small">{{ playedCount }} played from the archive.</p>
  </section>
</template>

<style scoped>
.archive h2 {
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 14px;
  line-height: 1.4;
  color: var(--mustard);
  margin: 0 0 6px;
}
.muted {
  color: var(--muted);
}
.err {
  color: var(--alarm);
}
.small {
  margin-top: 10px;
  font-size: 17px;
}
.go {
  display: grid;
  place-items: center;
  width: 100%;
  min-height: 56px;
  margin-top: 12px;
  border: 3px solid var(--line);
  background: var(--mustard);
  color: var(--mustard-ink);
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 12px;
  line-height: 1.5;
  text-align: center;
  text-decoration: none;
  box-shadow: 4px 4px 0 var(--line);
  cursor: pointer;
}
.go:disabled {
  opacity: 0.6;
  cursor: default;
}
.go:active:not(:disabled) {
  transform: translate(3px, 3px);
  box-shadow: 1px 1px 0 var(--line);
}
.go:focus-visible {
  outline: 3px solid var(--ink);
  outline-offset: 2px;
}
</style>
