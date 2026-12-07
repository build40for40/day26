<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { buildFlashGame, formatTime, londonDate, londonDateLabel, MAX_NAME_LENGTH, ROUNDS, SYMBOLS } from '@day26/shared'
import { postScore } from './api'
import { getAuth } from './auth'
import { FlashGame } from './game'
import Leaderboard from './Leaderboard.vue'
import { clearAttempt, loadAttempt, saveAttempt, saveName, savedName } from './storage'

const home = import.meta.env.BASE_URL
const date = londonDate()
const dateLabel = londonDateLabel(date)

// One go a day per device, because the numbers are the same all day. A reload mid game counts as the go.
const earlier = loadAttempt(date)
// 'left' is a game that was started and never finished.
const stage = ref<'intro' | 'playing' | 'left' | 'done'>(
  earlier ? (earlier.status === 'started' ? 'left' : 'done') : 'intro',
)
// Older saved goes have no count: a finished one was all right, an ended one wasn't.
const correct = ref(earlier?.correct ?? (earlier?.status === 'done' ? ROUNDS : 0))
const answers = ref<number[]>(earlier?.answers ?? [])
const allCorrect = computed(() => correct.value === ROUNDS)

const totalMs = ref(earlier?.totalMs ?? 0)
const holdMs = ref(earlier?.holdMs ?? 0)
const posted = ref(earlier?.posted ?? false)

const game = ref<FlashGame | null>(null)
const live = reactive({ now: 0 })
const answer = ref('')
const message = ref('')
const name = ref(savedName())
const saving = ref(false)
const saveError = ref('')
const board = ref<InstanceType<typeof Leaderboard> | null>(null)

// Playing needs no account. Sign-in is only asked for once there's a score to post.
const signedIn = ref<boolean | null>(null)
const authError = ref('')

async function checkSignIn() {
  if (stage.value !== 'done' || !allCorrect.value || posted.value) return
  authError.value = ''
  try {
    signedIn.value = (await getAuth()).getUser() !== null
  } catch {
    signedIn.value = false
    authError.value = "Sign-in isn't loading right now. Try again."
  }
}
onMounted(checkSignIn)

async function signIn() {
  authError.value = ''
  try {
    await (await getAuth()).signIn()
  } catch {
    authError.value = "Sign-in isn't loading right now. Try again."
  }
}

let tick = 0
const stopTick = () => window.clearInterval(tick)
onBeforeUnmount(stopTick)

const RESET_TAPS = 5
let taps: number[] = []
function tapCheetah() {
  const now = Date.now()
  taps = [...taps.filter((t) => now - t < 2000), now]
  if (taps.length >= RESET_TAPS) {
    taps = []
    hardReset()
  }
}

function hardReset() {
  release()
  clearAttempt(date)
  game.value = null
  answer.value = ''
  message.value = ''
  saveError.value = ''
  totalMs.value = 0
  holdMs.value = 0
  correct.value = 0
  answers.value = []
  posted.value = false
  stage.value = 'intro'
}

function start() {
  saveAttempt(date, { status: 'started' })
  game.value = reactive(new FlashGame(buildFlashGame(date))) as FlashGame
  answer.value = ''
  message.value = ''
  stage.value = 'playing'
}

const round = computed(() => game.value?.current)
const looking = computed(() => game.value?.looking ?? false)
const elapsed = computed(() => game.value?.elapsed(live.now) ?? 0)

function press(event: Event) {
  event.preventDefault()
  const g = game.value
  if (!g || g.looking) return
  g.pressStart(performance.now())
  live.now = performance.now()
  tick = window.setInterval(() => (live.now = performance.now()), 50)
  message.value = ''
}

function release() {
  const g = game.value
  if (!g?.looking) return
  g.pressEnd(performance.now())
  stopTick()
}

function submit() {
  const g = game.value
  if (!g) return
  release()
  const result = g.submit(answer.value, performance.now())
  if (result === 'no-look') {
    message.value = 'Hold the button to see the numbers first.'
    return
  }
  answer.value = ''
  message.value = result === 'wrong' && g.status !== 'done' ? "Not quite. On to the next one, but today's leaderboard is gone." : ''
  if (g.status === 'done') {
    totalMs.value = g.totalMs
    holdMs.value = g.holdMs
    correct.value = g.correct
    answers.value = [...g.answers]
    saveAttempt(date, { status: 'done', totalMs: g.totalMs, holdMs: g.holdMs, correct: g.correct, answers: [...g.answers] })
    stage.value = 'done'
    void checkSignIn()
  }
}

async function post() {
  saving.value = true
  saveError.value = ''
  try {
    const token = await (await getAuth()).getAccessToken()
    await postScore({ date, name: name.value, totalMs: totalMs.value, answers: answers.value }, token)
    saveName(name.value)
    posted.value = true
    saveAttempt(date, { status: 'done', totalMs: totalMs.value, holdMs: holdMs.value, correct: correct.value, answers: answers.value, posted: true })
    await board.value?.load()
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : "Your score didn't save. Try again."
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <main>
    <p><a :href="home">All games</a></p>
    <header>
      <h1>Cheetah Maths</h1>
      <span class="cheetah" aria-hidden="true" @click="tapCheetah">🐆</span>
    </header>

    <template v-if="stage === 'intro'">
      <p class="muted">Today's game, {{ dateLabel }} (London). Everyone gets the same numbers.</p>
      <div class="card">
        <p>Flash the cheetah is fast, and so are you. Hold the button to see two numbers, let go and work out the answer.</p>
        <p>Your time is how long you hold plus how long you take to answer, and every extra look adds to it. {{ ROUNDS }} rounds, lowest total wins. You play all {{ ROUNDS }} whatever happens, but only {{ ROUNDS }} out of {{ ROUNDS }} goes on the leaderboard.</p>
        <p class="muted">You get one go a day.</p>
      </div>
      <button @click="start">Start</button>
    </template>

    <template v-else-if="stage === 'playing' && round && game">
      <p class="muted">Round {{ game.round + 1 }} of {{ ROUNDS }} · time {{ formatTime(elapsed) }}</p>
      <div class="card sum" :class="{ hidden: !looking }" aria-live="off">
        <template v-if="looking">
          <span class="num">{{ round.a }}</span>
          <span class="op">{{ SYMBOLS[round.op] }}</span>
          <span class="num">{{ round.b }}</span>
        </template>
        <template v-else>
          <span class="num">••••</span>
          <span class="op">{{ SYMBOLS[round.op] }}</span>
          <span class="num">••••</span>
        </template>
      </div>
      <button
        class="hold"
        :class="{ down: looking }"
        @pointerdown="press"
        @pointerup="release"
        @pointercancel="release"
        @pointerleave="release"
        @contextmenu.prevent
        @keydown.space.prevent="press"
        @keyup.space.prevent="release"
      >
        {{ looking ? 'Looking…' : game.hasLooked ? 'Hold to look again' : 'Hold to look' }}
      </button>
      <form @submit.prevent="submit">
        <label class="muted" for="answer">Your answer</label>
        <input id="answer" v-model="answer" inputmode="numeric" pattern="[0-9]*" autocomplete="off" />
        <p v-if="message" class="error">{{ message }}</p>
        <button type="submit" :disabled="answer.trim() === ''">Answer</button>
      </form>
    </template>

    <template v-else-if="stage === 'left'">
      <div class="card">
        <h2>You left today's game</h2>
        <p>It was started on this phone and not finished, so there's no score today. Come back tomorrow for a fresh game, same for everyone.</p>
      </div>
      <Leaderboard :date="date" />
    </template>

    <template v-else-if="stage === 'done' && !allCorrect">
      <div class="card">
        <h2>{{ correct }} of {{ ROUNDS }} right</h2>
        <p class="total">{{ formatTime(totalMs) }}</p>
        <p v-if="holdMs" class="muted">Held {{ formatTime(holdMs) }}, answering {{ formatTime(totalMs - holdMs) }}.</p>
        <p>Only {{ ROUNDS }} out of {{ ROUNDS }} goes on the leaderboard. Come back tomorrow for a fresh game.</p>
      </div>
      <Leaderboard :date="date" />
    </template>

    <template v-else-if="stage === 'done'">
      <div class="card">
        <h2>All {{ ROUNDS }} right</h2>
        <p class="total">{{ formatTime(totalMs) }}</p>
        <p v-if="holdMs" class="muted">Held {{ formatTime(holdMs) }}, answering {{ formatTime(totalMs - holdMs) }}.</p>
        <p v-if="posted" class="muted">Your score is on the board. Back tomorrow for a new game.</p>
        <p v-else-if="signedIn === null && !authError" class="muted">One moment…</p>
        <div v-else-if="!signedIn">
          <p>Sign in to put your score on the leaderboard. It's saved on this phone, so it'll still be here when you're back.</p>
          <p v-if="authError" class="error">{{ authError }}</p>
          <button @click="signIn">Sign in to post my score</button>
        </div>
        <form v-else @submit.prevent="post">
          <label class="muted" for="name">Your name for the leaderboard</label>
          <input id="name" v-model="name" :maxlength="MAX_NAME_LENGTH" autocomplete="nickname" />
          <p v-if="saveError" class="error">{{ saveError }}</p>
          <button type="submit" :disabled="saving || name.trim() === ''">{{ saving ? 'Saving…' : 'Post my score' }}</button>
        </form>
      </div>
      <Leaderboard ref="board" :date="date" />
    </template>
  </main>
</template>

<style scoped>
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.cheetah {
  font-size: 2.25rem;
  line-height: 1;
  padding: 0.25rem;
  user-select: none;
  -webkit-user-select: none;
  touch-action: manipulation;
}
h2 {
  font-size: 1.2rem;
  margin: 0 0 0.5rem;
}
.sum {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.25rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 2.25rem;
  padding: 1.25rem;
  user-select: none;
}
.sum.hidden {
  color: var(--muted);
}
.sum .op {
  font-size: 1.5rem;
}
.hold {
  min-height: 5rem;
  font-size: 1.25rem;
  margin: 0.75rem 0;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.hold.down {
  background: var(--good);
}
form {
  margin-top: 1rem;
}
form button {
  margin-top: 0.75rem;
}
.total {
  font-size: 2.5rem;
  font-weight: 800;
  margin: 0;
}
.error {
  color: var(--bad);
}
</style>
