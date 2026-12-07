<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { londonDate, MAX_NAME_LENGTH, type AnalFriendsScoreSubmission, type RoundResult } from '@day26/shared'
import { getAuth, returnToCurrentPage } from '../flash/auth'
import { savedName, saveName } from '../flash/storage'

/**
 * Today's leaderboard on the score screen. Anyone can read it. Posting needs a sign-in, which goes
 * through Flash's allowlisted callback and comes straight back here. The Worker marks the answers
 * itself, so all this sends is what was typed and how long each bill took.
 */
const props = defineProps<{ date: string; timer: number; results: RoundResult[]; posted: boolean; testGame: boolean }>()
const emit = defineEmits<{ posted: [] }>()

const api = `${import.meta.env.BASE_URL}api/anal-friends`
// Only today's real game: not a test reset, and not another day played with ?date in dev.
const eligible = !props.testGame && props.date === londonDate()
const name = ref(savedName())
const signedIn = ref<boolean | null>(null)
const busy = ref(false)
const error = ref('')
const boardError = ref(false)
const rows = ref<{ name: string; billsRight: number; points: number; timer: number; totalMs: number }[] | null>(null)
const section = ref<HTMLElement | null>(null)

async function load() {
  boardError.value = false
  try {
    const res = await fetch(`${api}/leaderboard?date=${encodeURIComponent(props.date)}`)
    if (!res.ok) throw new Error('Leaderboard unavailable')
    rows.value = (await res.json()).scores
  } catch {
    boardError.value = true
  }
}

async function checkSignIn() {
  if (!eligible || props.posted) return
  try {
    signedIn.value = (await getAuth()).getUser() !== null
  } catch {
    signedIn.value = false
  }
}

async function signIn() {
  busy.value = true
  error.value = ''
  try {
    await (await getAuth()).signIn({ state: { returnTo: returnToCurrentPage('#leaderboard') } })
  } catch {
    error.value = 'Sign-in isn’t loading. Try again.'
  } finally {
    busy.value = false
  }
}

async function post() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const token = await (await getAuth()).getAccessToken()
    const body: AnalFriendsScoreSubmission = { date: props.date, name: name.value, timer: props.timer, results: props.results }
    const res = await fetch(`${api}/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    })
    if (res.status === 401) signedIn.value = false
    // 409 means this account already posted today, which is as good as posted.
    if (!res.ok && res.status !== 409) {
      const result = await res.json().catch(() => null)
      throw new Error(result?.error ?? 'Couldn’t post your score. Try again.')
    }
    if (res.ok) saveName(name.value)
    emit('posted')
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Couldn’t post your score. Try again.'
  } finally {
    busy.value = false
  }
}

const secs = (ms: number) => `${Math.round(ms / 1000)}s`

onMounted(() => {
  void load()
  void checkSignIn()
  if (window.location.hash === '#leaderboard') {
    section.value?.scrollIntoView({ block: 'start' })
  }
})
</script>

<template>
  <section id="leaderboard" ref="section" class="card board">
    <h2>Today’s leaderboard</h2>
    <p class="muted">Most points wins. Quicker total time breaks a tie.</p>

    <p v-if="posted" class="ok" role="status">You’re on the board.</p>
    <template v-else-if="eligible">
      <p v-if="signedIn === null" class="muted">Checking sign-in…</p>
      <template v-else-if="!signedIn">
        <p>Sign in to put your score up. Playing never needs an account.</p>
        <button class="go" type="button" :disabled="busy" @click="signIn">Sign in to post my score</button>
      </template>
      <form v-else class="post" @submit.prevent="post">
        <label for="af-name">Your name on the board</label>
        <input id="af-name" v-model="name" :maxlength="MAX_NAME_LENGTH" autocomplete="nickname" required />
        <button class="go" type="submit" :disabled="busy || !name.trim()">{{ busy ? 'Posting…' : 'Post my score' }}</button>
      </form>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
    </template>
    <p v-else class="muted">Only today’s real game goes on the board.</p>

    <template v-if="boardError">
      <p role="status">The leaderboard couldn’t load.</p>
      <button class="go" type="button" @click="load">Try again</button>
    </template>
    <p v-else-if="rows === null" class="muted">Loading…</p>
    <p v-else-if="rows.length === 0" class="muted">Nobody yet. Be first.</p>
    <ol v-else class="rows">
      <li v-for="(row, i) in rows" :key="i">
        <span class="rank">{{ i + 1 }}</span>
        <span class="who">{{ row.name }}</span>
        <span class="pts">{{ row.points }}</span>
        <span class="meta">{{ row.billsRight }}/5 · ⏱{{ row.timer }}s · {{ secs(row.totalMs) }}</span>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.board h2 {
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 14px;
  line-height: 1.4;
  color: var(--mustard);
  margin: 0 0 6px;
}
.go {
  display: block;
  width: 100%;
  min-height: 56px;
  margin-top: 12px;
  border: 3px solid var(--line);
  background: var(--mustard);
  color: var(--mustard-ink);
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 12px;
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
.muted {
  color: var(--muted);
}
.ok {
  color: var(--happy);
}
.err {
  color: var(--alarm);
}
.post {
  display: grid;
  gap: 8px;
}
.post input {
  min-height: 48px;
  padding: 0 12px;
  border: 3px solid var(--line);
  background: var(--paper);
  color: var(--mustard-ink);
  font: inherit;
  font-size: 22px;
}
.rows {
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}
.rows li {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr) auto;
  column-gap: 10px;
  padding: 6px 0;
  border-top: 2px dashed rgba(253, 241, 220, 0.2);
}
.rank {
  grid-row: span 2;
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 11px;
  color: var(--mustard);
  padding-top: 4px;
}
.who {
  min-width: 0;
  overflow-wrap: anywhere;
}
.pts {
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 12px;
  color: var(--mustard);
  align-self: center;
}
.meta {
  grid-column: 2 / -1;
  color: var(--muted);
  font-size: 17px;
}
</style>
