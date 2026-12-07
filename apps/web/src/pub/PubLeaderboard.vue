<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { formatPounds, MAX_NAME_LENGTH, type PubScoreSubmission } from '@day26/shared'
import { getAuth, returnToCurrentPage } from '../flash/auth'
import { savedName, saveName } from '../flash/storage'
import { loadPubDay, savePubDay } from './storage'

const props = defineProps<{ date: string }>()
const api = `${import.meta.env.BASE_URL}api/pub`
const shift = loadPubDay(props.date)
const eligible = Boolean(shift?.done && !shift.abandoned && shift.scoreEvents?.length)
const posted = ref(Boolean(shift?.posted))
const name = ref(savedName())
const signedIn = ref<boolean | null>(null)
const busy = ref(false)
const postError = ref('')
const boardError = ref(false)
const rows = ref<{ name: string; takingsPence: number; ordersServed: number }[] | null>(null)
const section = ref<HTMLElement | null>(null)

async function load() {
  boardError.value = false
  try {
    const response = await fetch(`${api}/leaderboard?date=${encodeURIComponent(props.date)}`)
    if (!response.ok) throw new Error('Leaderboard unavailable')
    rows.value = (await response.json()).scores
  } catch {
    boardError.value = true
  }
}

async function checkSignIn() {
  if (!eligible || posted.value) return
  try {
    signedIn.value = (await getAuth()).getUser() !== null
  } catch {
    signedIn.value = false
  }
}

async function signIn() {
  busy.value = true
  postError.value = ''
  try {
    await (await getAuth()).signIn({ state: { returnTo: returnToCurrentPage('#leaderboard') } })
  } catch {
    postError.value = 'Sign-in isn’t loading. Try again.'
  } finally {
    busy.value = false
  }
}

async function post() {
  if (busy.value || !shift?.scoreEvents?.length) return
  busy.value = true
  postError.value = ''
  try {
    const token = await (await getAuth()).getAccessToken()
    const score: PubScoreSubmission = { date: props.date, name: name.value, events: shift.scoreEvents }
    const response = await fetch(`${api}/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(score),
    })
    if (response.status === 401) signedIn.value = false
    if (!response.ok && response.status !== 409) {
      const result = await response.json().catch(() => null)
      throw new Error(result?.error ?? 'Couldn’t post your score. Try again.')
    }
    if (response.ok) saveName(name.value)
    posted.value = true
    savePubDay(props.date, { ...shift, posted: true })
    await load()
  } catch (error) {
    postError.value = error instanceof Error ? error.message : 'Couldn’t post your score. Try again.'
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  void load()
  void checkSignIn()
  if (window.location.hash === '#leaderboard') {
    section.value?.scrollIntoView({ block: 'start' })
  }
})
</script>

<template>
  <section id="leaderboard" ref="section" class="card pub-leaderboard">
    <h2>Today’s Pub leaderboard</h2>
    <p class="muted">Highest total takings, including tips, wins.</p>

    <p v-if="posted" role="status">Your score is on the board.</p>
    <template v-else-if="eligible">
      <p v-if="signedIn === null" class="muted">Checking sign-in…</p>
      <button v-else-if="!signedIn" type="button" :disabled="busy" @click="signIn">Sign in to post my score</button>
      <form v-else @submit.prevent="post">
        <label for="pub-score-name">Your leaderboard name</label>
        <input id="pub-score-name" v-model="name" :maxlength="MAX_NAME_LENGTH" autocomplete="nickname" required />
        <button type="submit" :disabled="busy || !name.trim()">{{ busy ? 'Posting…' : 'Post my score' }}</button>
      </form>
      <p v-if="postError" role="alert">{{ postError }}</p>
    </template>
    <p v-else-if="shift?.abandoned" class="muted">Only completed shifts can be posted.</p>
    <p v-else class="muted">This shift was saved without a leaderboard record. You can post after a new shift.</p>

    <template v-if="boardError">
      <p role="status">The leaderboard couldn’t load.</p>
      <button type="button" class="secondary" @click="load">Try again</button>
    </template>
    <p v-else-if="rows === null" class="muted">Loading…</p>
    <p v-else-if="rows.length === 0" class="muted">No scores yet.</p>
    <ol v-else>
      <li v-for="(row, index) in rows" :key="index">
        <div><span>{{ row.name }}</span><strong>{{ formatPounds(row.takingsPence) }}</strong></div>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.pub-leaderboard { margin: 0; }
h2 { margin: 0; font-size: 1.2rem; }
form { display: grid; gap: .45rem; }
ol { margin: .65rem 0 0; padding-inline-start: 1.5rem; }
li { padding: .45rem .1rem; border-top: 1px solid var(--line); }
li div { display: flex; justify-content: space-between; gap: .8rem; }
li span { min-width: 0; overflow-wrap: anywhere; }
li strong { flex-shrink: 0; font-variant-numeric: tabular-nums; }
</style>
