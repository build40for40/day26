<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { buildFlashGame, buildRandomFlashGame, formatTime, londonDate, londonDateLabel, ROUNDS, SYMBOLS } from '@day26/shared'
import { postScore } from './api'
import { defaultPlayerName, getAuth, returnToCurrentPage, type AuthUser } from './auth'
import { FlashGame } from './game'
import Leaderboard from './Leaderboard.vue'
import FlashWordmark from './FlashWordmark.vue'
import FlashVoice from './FlashVoice.vue'
import flashPortrait from './flash-portrait.webp'
import { clearAttempt, loadAttempt, saveAttempt, saveName, savedName } from './storage'

const home = import.meta.env.BASE_URL
const date = londonDate()
const dateLabel = londonDateLabel(date)

// Today's daily puzzle is tracked per device. A reload mid daily game counts as the daily attempt; signed-in players can replay random puzzles after.
const earlier = loadAttempt(date)
// 'left' is a daily game that was started and never finished.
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
const practicing = ref(false)
const replaying = ref(false)
const replayDone = ref(false)
const replayTotalMs = ref(0)
const replayHoldMs = ref(0)
const replayCorrect = ref(0)
const replayAllCorrect = computed(() => replayCorrect.value === ROUNDS)

const live = reactive({ now: 0 })
const answer = ref('')
const reaction = ref<'idle' | 'peek' | 'right' | 'wrong'>('idle')
const rightLines = ['Purrfect. I’ll allow it.', 'That was pawsitively quick. Irritating.', 'Purrhaps you’ve done this before.']
const flashLine = computed(() => {
  if (practicing.value) {
    if (reaction.value === 'right') return 'Purrfect. I’ll allow it.'
    if (reaction.value === 'wrong') return 'A whisker off. Have another go.'
    return 'A rehearsal, darling. Even I have those.'
  }
  if (replaying.value) {
    if (replayDone.value) return replayAllCorrect.value ? 'Five out of five. Purrfectly respectable.' : 'A whisker off. Fancy another go?'
    if (reaction.value === 'wrong') return 'A whisker off.'
    if (reaction.value === 'right' && game.value) return rightLines[(game.value.round - 1) % rightLines.length]
    return ''
  }
  if (stage.value === 'intro') return 'Take your time, darling. I’m counting.'
  if (posted.value) return 'Purrfect. I suppose we’ll have to put that up.'
  if (stage.value === 'done') return allCorrect.value ? 'Five out of five. Purrfectly respectable.' : 'A whisker off. Fancy another go?'
  if (reaction.value === 'wrong') return 'A whisker off.'
  if (reaction.value === 'right' && game.value) return rightLines[(game.value.round - 1) % rightLines.length]
  return ''
})
const message = ref('')
const saving = ref(false)
const saveError = ref('')
const board = ref<InstanceType<typeof Leaderboard> | null>(null)

// Playing today's puzzle needs no account. Sign-in unlocks automatic leaderboard submission and unlimited random replays.
const signedIn = ref<boolean | null>(null)
const currentUser = ref<AuthUser | null>(null)
const authError = ref('')

async function autoPostScore(user: AuthUser) {
  if (saving.value || posted.value || stage.value !== 'done' || !allCorrect.value || answers.value.length !== ROUNDS) return
  saving.value = true
  saveError.value = ''
  try {
    const playerName = defaultPlayerName(user, savedName())
    const token = await (await getAuth()).getAccessToken()
    await postScore({ date, name: playerName, totalMs: totalMs.value, answers: answers.value }, token)
    saveName(playerName)
    posted.value = true
    saveAttempt(date, {
      status: 'done',
      totalMs: totalMs.value,
      holdMs: holdMs.value,
      correct: correct.value,
      answers: answers.value,
      posted: true,
    })
    await board.value?.load()
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : "Your score didn't save. Try again."
  } finally {
    saving.value = false
  }
}

async function syncAuthAndAutoPost() {
  if (practicing.value || (stage.value !== 'done' && stage.value !== 'left')) return
  authError.value = ''
  try {
    const user = (await getAuth()).getUser()
    currentUser.value = user
    signedIn.value = user !== null
    if (user) await autoPostScore(user)
  } catch {
    currentUser.value = null
    signedIn.value = false
    authError.value = "Sign-in isn't loading right now. Try again."
  }
}

onMounted(() => {
  if (new URLSearchParams(window.location.search).has('practice')) startPractice()
  else void syncAuthAndAutoPost()
})

async function playAgain() {
  if (signedIn.value) {
    startReplay()
    return
  }
  authError.value = ''
  try {
    const auth = await getAuth()
    const user = auth.getUser()
    currentUser.value = user
    signedIn.value = user !== null
    if (user) {
      await autoPostScore(user)
      startReplay()
      return
    }
    await auth.signIn({ state: { returnTo: returnToCurrentPage() } })
  } catch {
    signedIn.value = false
    authError.value = "Sign-in isn't loading right now. Try again."
  }
}

async function retryAutoPost() {
  if (currentUser.value) {
    await autoPostScore(currentUser.value)
  } else {
    await syncAuthAndAutoPost()
  }
}

let tick = 0
function stopTick() {
  window.clearInterval(tick)
  tick = 0
}
onBeforeUnmount(stopTick)

const RESET_TAPS = 5
let taps: number[] = []
function tapCheetah() {
  if (practicing.value) return
  const now = Date.now()
  taps = [...taps.filter((t) => now - t < 2000), now]
  if (taps.length >= RESET_TAPS) {
    taps = []
    hardReset()
  }
}

function hardReset() {
  release()
  stopTick()
  clearAttempt(date)
  game.value = null
  replaying.value = false
  replayDone.value = false
  replayTotalMs.value = 0
  replayHoldMs.value = 0
  replayCorrect.value = 0
  reaction.value = 'idle'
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

function startPractice() {
  const a = 12 + Math.floor(Math.random() * 18)
  const b = 3 + Math.floor(Math.random() * 15)
  practicing.value = true
  replaying.value = false
  replayDone.value = false
  prepareGame(new FlashGame([{ a, b, op: 'add', answer: a + b }]))
}

function clearPracticeLink() {
  const url = new URL(window.location.href)
  if (url.searchParams.has('practice')) {
    url.searchParams.delete('practice')
    window.history.replaceState(window.history.state, '', url)
  }
}

function leavePractice() {
  clearPracticeLink()
  stopTick()
  game.value = null
  practicing.value = false
  reaction.value = 'idle'
  void syncAuthAndAutoPost()
}

function prepareGame(nextGame: FlashGame) {
  stopTick()
  game.value = reactive(nextGame) as FlashGame
  reaction.value = 'idle'
  answer.value = ''
  message.value = ''
}

function start() {
  clearPracticeLink()
  saveAttempt(date, { status: 'started' })
  practicing.value = false
  replaying.value = false
  replayDone.value = false
  prepareGame(new FlashGame(buildFlashGame(date)))
  stage.value = 'playing'
}

function startReplay() {
  clearPracticeLink()
  practicing.value = false
  replaying.value = true
  replayDone.value = false
  replayTotalMs.value = 0
  replayHoldMs.value = 0
  replayCorrect.value = 0
  prepareGame(new FlashGame(buildRandomFlashGame()))
}

function leaveReplay() {
  release()
  stopTick()
  game.value = null
  replaying.value = false
  replayDone.value = false
  reaction.value = 'idle'
  message.value = ''
}

const round = computed(() => game.value?.current)
const looking = computed(() => game.value?.looking ?? false)
const elapsed = computed(() => game.value?.elapsed(live.now) ?? 0)
const isPlaying = computed(() => practicing.value || stage.value === 'playing' || (replaying.value && !replayDone.value))

function press(event: Event) {
  event.preventDefault()
  const g = game.value
  if (!g || g.looking) return
  g.pressStart(performance.now())
  reaction.value = 'peek'
  live.now = performance.now()
  if (!practicing.value && !tick) tick = window.setInterval(() => (live.now = performance.now()), 50)
  message.value = ''
}

function release() {
  const g = game.value
  if (!g?.looking) return
  g.pressEnd(performance.now())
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
  reaction.value = result === 'wrong' ? 'wrong' : 'right'
  if (practicing.value) return
  if (replaying.value) {
    message.value = result === 'wrong' && g.status !== 'done' ? 'Not quite. On to the next one.' : ''
    if (g.status === 'done') {
      stopTick()
      replayTotalMs.value = g.totalMs
      replayHoldMs.value = g.holdMs
      replayCorrect.value = g.correct
      replayDone.value = true
    }
    return
  }
  message.value = result === 'wrong' && g.status !== 'done' ? "Not quite. On to the next one, but today's leaderboard is gone." : ''
  if (g.status === 'done') {
    stopTick()
    totalMs.value = g.totalMs
    holdMs.value = g.holdMs
    correct.value = g.correct
    answers.value = [...g.answers]
    saveAttempt(date, { status: 'done', totalMs: g.totalMs, holdMs: g.holdMs, correct: g.correct, answers: [...g.answers] })
    stage.value = 'done'
    void syncAuthAndAutoPost()
  }
}
</script>

<template>
  <main class="shop-window">
    <a class="all-games" :href="home">← All games</a>
    <header>
      <h1><FlashWordmark /></h1>
      <span class="cheetah" aria-hidden="true" @click="tapCheetah">🐆</span>
    </header>

    <template v-if="!practicing && !replaying && stage === 'intro'">
      <p class="muted">Today's game, {{ dateLabel }} (London). Everyone gets the same numbers.</p>
      <div class="card">
        <p>Hold to peek at two numbers. Release to hide them, then enter your answer.</p>
        <p>Your time is how long you hold plus how long you take to answer, and every extra look adds to it. {{ ROUNDS }} rounds, lowest total wins. You play all {{ ROUNDS }} whatever happens, but only {{ ROUNDS }} out of {{ ROUNDS }} goes on the leaderboard.</p>
        <p class="muted">Play today's set puzzle first. Sign in to post your score and keep playing random puzzles after.</p>
      </div>
      <div class="game-actions">
        <button class="secondary" @click="startPractice">Try a practice round</button>
        <button @click="start">Start daily game</button>
      </div>
    </template>

    <template v-else-if="isPlaying && round && game">
      <template v-if="practicing">
        <h2>Practice round</h2>
        <p class="muted">Hold to see the numbers. Let go, then enter your answer. This won't use your daily attempt.</p>
      </template>
      <p v-else-if="replaying" class="muted">Replay · Round {{ game.round + 1 }} of {{ ROUNDS }} · time {{ formatTime(elapsed) }}</p>
      <p v-else class="muted">Round {{ game.round + 1 }} of {{ ROUNDS }} · time {{ formatTime(elapsed) }}</p>
      <div class="sum" :class="{ revealed: looking }" aria-live="off">
        <span class="number-card">{{ looking ? round.a : '' }}</span>
        <span class="operator" :key="game.round">{{ SYMBOLS[round.op] }}</span>
        <span class="number-card">{{ looking ? round.b : '' }}</span>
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
        @blur="release"
      >
        {{ looking ? 'Release to hide' : game.hasLooked ? 'Hold to peek again' : 'Hold to peek' }}
      </button>
      <form v-if="game.hasLooked && !looking" class="answer-form" @submit.prevent="submit">
        <label class="muted" for="answer">Your answer</label>
        <input id="answer" v-model="answer" inputmode="numeric" pattern="[0-9]*" autocomplete="off" />
        <button type="submit" :disabled="answer.trim() === ''">Answer</button>
      </form>
      <p v-if="message" class="error" role="status">{{ message }}</p>
      <button v-if="practicing" class="secondary leave-practice" @click="leavePractice">Leave practice</button>
      <button v-else-if="replaying" class="secondary leave-practice" @click="leaveReplay">Back to today's result</button>
    </template>

    <template v-else-if="practicing && game">
      <div class="card" role="status">
        <h2>{{ game.allCorrect ? 'That’s right' : 'A whisker off' }}</h2>
        <p>{{ game.rounds[0]?.a }} + {{ game.rounds[0]?.b }} = {{ game.rounds[0]?.answer }}</p>
        <p class="muted">{{ stage === 'intro' ? 'Your daily attempt is still available.' : 'Practice does not count towards today’s score.' }}</p>
      </div>
      <div class="game-actions">
        <button class="secondary" @click="startPractice">Practise again</button>
        <button v-if="stage === 'intro'" @click="start">Start daily game</button>
        <button v-else @click="leavePractice">Back to today’s game</button>
      </div>
    </template>

    <template v-else-if="replaying && replayDone">
      <div class="card result">
        <h2>{{ replayAllCorrect ? `All ${ROUNDS} right` : `${replayCorrect} of ${ROUNDS} right` }}</h2>
        <p class="total">{{ formatTime(replayTotalMs) }}</p>
        <p v-if="replayHoldMs" class="muted">Held {{ formatTime(replayHoldMs) }}, answering {{ formatTime(replayTotalMs - replayHoldMs) }}.</p>
        <p class="muted">Random replay · doesn't affect today's leaderboard.</p>
      </div>
      <div class="game-actions">
        <button @click="startReplay">Play again</button>
        <button class="secondary" @click="leaveReplay">Back to today's result</button>
      </div>
    </template>

    <template v-else-if="stage === 'left'">
      <div class="card">
        <h2>You left today's game</h2>
        <p>It was started on this device and not finished, so there's no score on today's leaderboard.</p>
        <p v-if="!signedIn" class="muted">Sign in to keep playing random puzzles.</p>
        <p v-if="authError" class="error">{{ authError }}</p>
        <button class="play-again" @click="playAgain">Play again</button>
      </div>
      <Leaderboard :date="date" />
    </template>

    <template v-else-if="stage === 'done' && !allCorrect">
      <div class="card">
        <h2>{{ correct }} of {{ ROUNDS }} right</h2>
        <p class="total">{{ formatTime(totalMs) }}</p>
        <p v-if="holdMs" class="muted">Held {{ formatTime(holdMs) }}, answering {{ formatTime(totalMs - holdMs) }}.</p>
        <p>Only {{ ROUNDS }} out of {{ ROUNDS }} goes on today's leaderboard.</p>
        <p v-if="!signedIn" class="muted">Sign in to keep playing random puzzles.</p>
        <p v-if="authError" class="error">{{ authError }}</p>
        <button class="play-again" @click="playAgain">Play again</button>
      </div>
      <Leaderboard :date="date" />
    </template>

    <template v-else-if="stage === 'done'">
      <div class="card result" :class="{ posted }">
        <h2>All {{ ROUNDS }} right</h2>
        <p class="total">{{ formatTime(totalMs) }}</p>
        <p v-if="holdMs" class="muted">Held {{ formatTime(holdMs) }}, answering {{ formatTime(totalMs - holdMs) }}.</p>
        <p v-if="posted" class="muted">Your score is on the leaderboard.</p>
        <p v-else-if="saving" class="muted">Saving your score to the leaderboard…</p>
        <p v-else-if="signedIn === null && !authError" class="muted">One moment…</p>
        <p v-else-if="!signedIn" class="muted">Sign in to post your score to the leaderboard and keep playing random puzzles.</p>
        <p v-if="authError" class="error">{{ authError }}</p>
        <p v-if="saveError" class="error">{{ saveError }}</p>
        <div class="game-actions play-again">
          <button v-if="signedIn && saveError && !posted" class="secondary" :disabled="saving" @click="retryAutoPost">Retry saving score</button>
          <button @click="playAgain">Play again</button>
        </div>
      </div>
      <Leaderboard ref="board" :date="date" />
    </template>

    <figure v-if="stage !== 'left' || practicing || replaying" class="flash" :class="[reaction, {
      'at-play': isPlaying,
      'with-fixture': !isPlaying,
    }]">
      <figcaption v-if="flashLine && !looking">{{ flashLine }}</figcaption>
      <FlashVoice v-if="!isPlaying" />
      <div class="flash-portrait">
        <img :src="flashPortrait" alt="Flash the cheetah" width="600" height="750" />
      </div>
    </figure>
  </main>
</template>

<style scoped src="./shop-window.css"></style>
