<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { archiveDates, billsRight, dinnerNumber, gameLabel, generateGame, londonDateLabel, ROUNDS_PER_GAME } from '@day26/shared'
import { analFriendsReturnState, getAuth } from '../flash/auth'
import { addUnlocks, loadDay, loadUnlocks } from './storage'

/**
 * The archive on the score screen: every earlier day's bills plus 100 bonus games from before launch,
 * £1 each. Buying needs a sign-in, so a game you paid for follows you to another phone.
 */
const props = defineProps<{ today: string; current: string }>()

const api = `${import.meta.env.BASE_URL}api/anal-friends/archive`
const page = `${import.meta.env.BASE_URL}anal-friends/`
const unlocked = ref(new Set(loadUnlocks()))
const signedIn = ref<boolean | null>(null)
const busy = ref('')
const error = ref('')
const shown = ref(9)

const dates = archiveDates(props.today)
const tiles = computed(() =>
  dates.slice(0, shown.value).map((date) => {
    const number = dinnerNumber(date)
    const results = loadDay(date)?.results ?? []
    const done = results.length >= ROUNDS_PER_GAME
    return {
      date,
      label: gameLabel(number),
      when: number >= 1 ? londonDateLabel(date) : '',
      score: done ? `${billsRight(generateGame(date), results)}/${ROUNDS_PER_GAME}` : '',
      open: done || results.length > 0 || unlocked.value.has(date),
      current: date === props.current,
    }
  }),
)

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

async function buy(date: string) {
  if (busy.value) return
  error.value = ''
  busy.value = date
  try {
    const auth = await getAuth()
    if (!auth.getUser()) {
      await auth.signIn({ state: analFriendsReturnState })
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
    <h2>The archive</h2>
    <p>One game a day is free. Want more? Any old day’s bills are £1 each, plus 100 bonus games from before we launched.</p>
    <p v-if="signedIn === false" class="muted">You’ll sign in first, so a game you buy works on any phone.</p>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <ul class="tiles">
      <li v-for="t in tiles" :key="t.date" :class="{ current: t.current }">
        <a v-if="t.open" class="tile" :href="`${page}?play=${t.date}`">
          <strong>{{ t.label }}</strong>
          <span v-if="t.when">{{ t.when }}</span>
          <em>{{ t.current ? 'Playing' : t.score || 'Play' }}</em>
        </a>
        <button v-else class="tile locked" type="button" :disabled="!!busy" @click="buy(t.date)">
          <strong>{{ t.label }}</strong>
          <span v-if="t.when">{{ t.when }}</span>
          <em>{{ busy === t.date ? '…' : '£1' }}</em>
        </button>
      </li>
    </ul>
    <button v-if="shown < dates.length" class="more" type="button" @click="shown += 12">Show older ({{ dates.length - shown }} more)</button>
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
.tiles {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}
.tile {
  display: grid;
  gap: 2px;
  width: 100%;
  min-height: 84px;
  padding: 8px 6px;
  border: 3px solid var(--line);
  background: var(--wall-2);
  color: var(--ink);
  font: inherit;
  font-size: 17px;
  text-align: center;
  text-decoration: none;
  cursor: pointer;
}
.tile strong {
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 10px;
  line-height: 1.4;
  color: var(--mustard);
}
.tile span {
  color: var(--muted);
}
.tile em {
  font-style: normal;
  font-size: 20px;
  color: var(--happy);
}
.locked em {
  color: var(--mustard);
}
.current .tile {
  border-color: var(--mustard);
}
.tile:disabled {
  opacity: 0.6;
  cursor: default;
}
.tile:focus-visible,
.more:focus-visible {
  outline: 3px solid var(--ink);
  outline-offset: 2px;
}
.more {
  display: block;
  width: 100%;
  min-height: 48px;
  margin-top: 10px;
  border: 3px solid var(--line);
  background: transparent;
  color: var(--ink);
  font: inherit;
  cursor: pointer;
}
</style>
