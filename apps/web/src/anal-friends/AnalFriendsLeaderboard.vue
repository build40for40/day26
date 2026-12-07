<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import PixelIcon from './PixelIcon.vue'

/**
 * Today's leaderboard on the score screen. Anyone can read it. Signed-in players' daily scores are
 * submitted automatically by the page; signed-out players can sign in to submit and unlock replays.
 */
const props = defineProps<{
  date: string
  eligible: boolean
  posted: boolean
  signedIn: boolean | null
  submitting: boolean
  submitError: string
  reloadKey: number
}>()
const emit = defineEmits<{ signIn: []; retrySubmit: [] }>()

const api = `${import.meta.env.BASE_URL}api/anal-friends`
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

watch(
  () => props.reloadKey,
  () => {
    void load()
  },
)

const secs = (ms: number) => `${Math.round(ms / 1000)}s`

onMounted(() => {
  void load()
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
        <p>Sign in to put your score on the board and unlock unlimited random games.</p>
        <button class="go" type="button" @click="emit('signIn')">Sign in</button>
      </template>
      <p v-else-if="submitting" class="muted" role="status">Submitting your score…</p>
      <template v-else-if="submitError">
        <p class="err" role="alert">{{ submitError }}</p>
        <button class="go" type="button" @click="emit('retrySubmit')">Try again</button>
      </template>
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
        <span class="meta">{{ row.billsRight }}/5 · <PixelIcon name="clock" />{{ row.timer }}s · {{ secs(row.totalMs) }}</span>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.board h2 {
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 14px;
  line-height: 1.4;
  color: var(--accent);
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
  border-top: 2px dashed rgba(0, 0, 0, 0.2);
}
.rank {
  grid-row: span 2;
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 11px;
  color: var(--accent);
  padding-top: 4px;
}
.who {
  min-width: 0;
  overflow-wrap: anywhere;
}
.pts {
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 12px;
  color: var(--accent);
  align-self: center;
}
.meta {
  grid-column: 2 / -1;
  color: var(--muted);
  font-size: 17px;
}
</style>
