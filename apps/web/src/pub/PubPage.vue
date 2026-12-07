<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  PUB_MAX_OPEN_ORDERS,
  MAX_PUB_SCORE_EVENTS,
  type PubScoreEvent,
  PubGame,
  createRandomPubGame,
  formatPounds,
  formatShiftTime,
  londonDate,
  londonDateLabel,
  pubShareText,
  pubShiftNumber,
  type PubActiveCustomer,
  type PubGameStatus,
} from '@day26/shared'
import { getAuth, returnToCurrentPage } from '../flash/auth'
import PubLeaderboard from './PubLeaderboard.vue'
import PubScene from './PubScene.vue'
import TillKeypad from './TillKeypad.vue'
import {
  currentPubStreak,
  loadPubDay,
  loadPubStats,
  recordPubResult,
  savePubDay,
  type PubDayState,
} from './storage'
import type { CustomerArchetype, PubSceneState } from './types'

const home = import.meta.env.BASE_URL

const devDate = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('date') : null
const date = devDate && /^\d{4}-\d{2}-\d{2}$/.test(devDate) ? devDate : londonDate()
const dateLabel = londonDateLabel(date)
const shiftNumber = pubShiftNumber(date)

const ARCHETYPE_BADGE: Record<CustomerArchetype, { icon: string; label: string }> = {
  regular: { icon: '🍺', label: 'Regular' },
  office: { icon: '💼', label: 'Office' },
  student: { icon: '🎒', label: 'Student' },
  'older-woman': { icon: '👒', label: 'Local' },
  tourist: { icon: '📸', label: 'Tourist' },
  'football-fan': { icon: '⚽', label: 'Fan' },
}

const CHEERS_LINES = ['Cheers!', 'Sorted!', 'Lovely stuff!', 'Top pouring!', 'Nicely done!']
const WRONG_LINES = [
  'Not quite. They are glaring at you. Try again.',
  'Wrong total. That cost a chunk of their patience.',
  'Check your sums! Still waiting on that round.',
]

let game = new PubGame(date)
const stats = ref(loadPubStats())
const streak = computed(() => currentPubStreak(stats.value, date))

const status = ref<PubGameStatus>('ready')
const isReplay = ref(false)
const elapsedMs = ref(0)
const ordersPence = ref(0)
const tipsPence = ref(0)
const takingsPence = computed(() => ordersPence.value + tipsPence.value)
const ordersServed = ref(0)
const abandoned = ref(false)
const openOrders = ref<PubActiveCustomer[]>([])
const selectedId = ref<number | null>(null)
const sceneState = ref<PubSceneState>(game.sceneState)

const signedIn = ref<boolean | null>(null)
const signingIn = ref(false)
const signInError = ref('')

const entry = ref('')
const feedback = ref('')
const feedbackTone = ref<'neutral' | 'good' | 'bad'>('neutral')
const copied = ref('')
const now = ref(Date.now())

const scoreEvents: PubScoreEvent[] = []

let cheersIdx = 0
let wrongIdx = 0
let rafId: number | null = null
let lastFrame: number | null = null
let clockInterval: number | undefined

const selectedOrder = computed(() => openOrders.value.find((c) => c.id === selectedId.value) ?? openOrders.value[0] ?? null)

const queueSeverity = computed(() => {
  if (openOrders.value.length >= PUB_MAX_OPEN_ORDERS - 1) return 'danger'
  if (openOrders.value.length >= PUB_MAX_OPEN_ORDERS - 3) return 'warn'
  return 'ok'
})

const shareText = computed(() =>
  pubShareText({
    date,
    takingsPence: takingsPence.value,
    ordersPence: ordersPence.value,
    tipsPence: tipsPence.value,
    ordersServed: ordersServed.value,
    elapsedMs: elapsedMs.value,
    replay: isReplay.value,
  }),
)

const resultHeading = computed(() => (abandoned.value ? 'Walked out mid shift!' : 'The pub is rammed!'))

const resultBlurb = computed(() => {
  if (abandoned.value) return "You left the till unattended, so the landlord called time on today's shift."
  if (ordersServed.value === 0) return 'Ten punters deep and not a single pint poured. Rough shift.'
  if (takingsPence.value >= 20_000) return 'Absolute machine behind the bar. The landlord is buying you a pint.'
  if (takingsPence.value >= 10_000) return 'Solid shift. Barely broke a sweat until the rush hit.'
  return 'Ten deep at the bar and the glass collector has done a runner.'
})

const londonClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

const untilNext = computed(() => {
  const [h = 0, m = 0, s = 0] = londonClock.format(now.value).split(':').map(Number)
  const left = 86_400 - (h * 3600 + m * 60 + s)
  return `${Math.floor(left / 3600)}:${String(Math.floor((left % 3600) / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`
})

function syncFromGame() {
  status.value = game.status
  elapsedMs.value = game.elapsedMs
  ordersPence.value = game.ordersTotalPence
  tipsPence.value = game.tipsTotalPence
  ordersServed.value = game.ordersServed
  openOrders.value = game.openOrders.map((c) => ({ ...c }))
  selectedId.value = game.selectedOrder?.id ?? null
  sceneState.value = game.sceneState
}

function buildDaySnapshot(done: boolean, isAbandoned = false, recorded = false): PubDayState {
  return {
    started: true,
    done,
    abandoned: isAbandoned || undefined,
    recorded: recorded || undefined,
    takingsPence: game.takingsPence,
    ordersPence: game.ordersTotalPence,
    tipsPence: game.tipsTotalPence,
    ordersServed: game.ordersServed,
    elapsedMs: Math.round(game.elapsedMs),
    scoreEvents: done && !isAbandoned && scoreEvents.length <= MAX_PUB_SCORE_EVENTS ? scoreEvents : undefined,
  }
}

async function refreshAuth(): Promise<boolean> {
  try {
    const authed = (await getAuth()).getUser() !== null
    signedIn.value = authed
    return authed
  } catch {
    signedIn.value = false
    return false
  }
}

async function handleSignIn() {
  if (signingIn.value) return
  signingIn.value = true
  signInError.value = ''
  try {
    await (await getAuth()).signIn({ state: { returnTo: returnToCurrentPage() } })
  } catch {
    signInError.value = 'Sign-in isn’t loading. Try again.'
  } finally {
    signingIn.value = false
  }
}

function startReplayShift() {
  stopLoop()
  isReplay.value = true
  abandoned.value = false
  copied.value = ''
  entry.value = ''
  scoreEvents.length = 0
  game = createRandomPubGame()
  game.start()
  feedback.value = 'Fresh random shift! Add up the first round.'
  feedbackTone.value = 'neutral'
  syncFromGame()
  if (document.hidden) {
    game.pause()
    syncFromGame()
  } else {
    scheduleFrame()
  }
}

async function handlePlayAgain() {
  if (signingIn.value) return
  const authed = signedIn.value === null ? await refreshAuth() : signedIn.value
  if (!authed) {
    await handleSignIn()
    return
  }
  startReplayShift()
}

function finishShift() {
  stopLoop()
  if (!isReplay.value) {
    stats.value = recordPubResult(date, {
      takingsPence: game.takingsPence,
      ordersServed: game.ordersServed,
    })
    savePubDay(date, buildDaySnapshot(true, false, true))
  }
  syncFromGame()
  void refreshAuth()
}

function stopLoop() {
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId)
    rafId = null
  }
  lastFrame = null
}

function scheduleFrame() {
  if (rafId !== null || game.status !== 'playing') return
  rafId = window.requestAnimationFrame(stepFrame)
}

function stepFrame(timestamp: number) {
  rafId = null
  if (game.status !== 'playing') return
  if (lastFrame === null) {
    lastFrame = timestamp
    scheduleFrame()
    return
  }
  const dt = Math.min(100, Math.max(0, timestamp - lastFrame))
  lastFrame = timestamp
  if (!isReplay.value && dt > 0 && scoreEvents.length <= MAX_PUB_SCORE_EVENTS) scoreEvents.push(dt)
  const { gameOver } = game.tick(dt)
  if (gameOver) {
    finishShift()
    return
  }
  syncFromGame()
  scheduleFrame()
}

function startShift() {
  if (status.value !== 'ready') return
  game.start()
  savePubDay(date, buildDaySnapshot(false))
  feedback.value = 'First punter at the bar. Add up their round!'
  feedbackTone.value = 'neutral'
  syncFromGame()
  if (document.hidden) {
    game.pause()
    syncFromGame()
  } else {
    scheduleFrame()
  }
}

function selectCustomerById(id: number) {
  if (game.status !== 'playing') return
  if (game.select(id)) {
    syncFromGame()
  }
}

function handleServe(pence: number) {
  if (game.status !== 'playing') return
  const order = game.selectedOrder
  if (!isReplay.value && order && scoreEvents.length <= MAX_PUB_SCORE_EVENTS) scoreEvents.push([order.id, pence])
  const outcome = game.serve(pence)
  if (!outcome.ok) {
    if (outcome.reason === 'wrong') {
      entry.value = ''
      feedback.value = WRONG_LINES[wrongIdx++ % WRONG_LINES.length]!
      feedbackTone.value = 'bad'
      syncFromGame()
    }
    return
  }
  entry.value = ''
  if (outcome.tipPence > 0) {
    const cheer = CHEERS_LINES[cheersIdx++ % CHEERS_LINES.length]!
    feedback.value = `${cheer} ${formatPounds(outcome.orderPence)} + ${formatPounds(outcome.tipPence)} tip.`
  } else {
    feedback.value = `Served for ${formatPounds(outcome.orderPence)}. No tip, they waited ages.`
  }
  feedbackTone.value = 'good'
  if (!isReplay.value) savePubDay(date, buildDaySnapshot(false))
  syncFromGame()
}

async function copyScore() {
  try {
    await navigator.clipboard.writeText(shareText.value)
    copied.value = 'Copied. Go and brag.'
  } catch {
    const box = document.getElementById('pub-share-text') as HTMLTextAreaElement | null
    box?.select()
    copied.value = 'Selected. Copy it from there.'
  }
}

function onVisibilityChange() {
  if (document.hidden) {
    if (game.status === 'playing') {
      game.pause()
      stopLoop()
      if (!isReplay.value) savePubDay(date, buildDaySnapshot(false))
      syncFromGame()
    }
  } else if (game.status === 'paused') {
    game.resume()
    syncFromGame()
    scheduleFrame()
  }
}

function onPageHide() {
  if (!isReplay.value && (game.status === 'playing' || game.status === 'paused')) {
    savePubDay(date, buildDaySnapshot(false))
  }
}

// Restore today's saved shift if this device already started today.
const saved = loadPubDay(date)
if (saved && saved.started) {
  const wasAbandoned = !saved.done
  abandoned.value = Boolean(saved.abandoned || wasAbandoned)
  ordersPence.value = saved.ordersPence
  tipsPence.value = saved.tipsPence
  ordersServed.value = saved.ordersServed
  elapsedMs.value = saved.elapsedMs
  status.value = 'gameover'
  game.status = 'gameover'
  game.ordersTotalPence = saved.ordersPence
  game.tipsTotalPence = saved.tipsPence
  game.ordersServed = saved.ordersServed
  game.elapsedMs = saved.elapsedMs
  sceneState.value = game.sceneState

  if (!saved.recorded) {
    stats.value = recordPubResult(date, {
      takingsPence: saved.takingsPence,
      ordersServed: saved.ordersServed,
    })
  }
  if (wasAbandoned || !saved.recorded) {
    savePubDay(date, {
      ...saved,
      done: true,
      abandoned: abandoned.value || undefined,
      recorded: true,
    })
  }
}

onMounted(() => {
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('pagehide', onPageHide)
  clockInterval = window.setInterval(() => {
    now.value = Date.now()
  }, 1000)
  if (status.value === 'gameover') {
    void refreshAuth()
  }
})

onBeforeUnmount(() => {
  stopLoop()
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('pagehide', onPageHide)
  if (clockInterval !== undefined) window.clearInterval(clockInterval)
})
</script>

<template>
  <main
    class="pub"
    :class="{
      active: status === 'playing' || status === 'paused',
      ready: status === 'ready',
      gameover: status === 'gameover',
    }"
  >
    <header class="top">
      <a class="back" :href="home">← All games</a>
      <strong class="title">Pub Maths</strong>
      <span class="takings">{{ formatPounds(takingsPence) }}</span>
    </header>

    <div class="scene-wrap">
      <PubScene :state="sceneState" @select-customer="selectCustomerById" />
    </div>

    <section v-if="status === 'ready'" class="card intro">
      <p class="eyebrow">Shift #{{ shiftNumber }} · {{ dateLabel }}</p>
      <h1>Behind the till</h1>
      <p>
        Customers pile in, order rounds and slowly lose the plot. Add up the selected ticket, type the total and hit
        Serve.
      </p>
      <ul class="rules">
        <li>Faster service earns bigger tips, up to 15%.</li>
        <li>Wrong total? They frown, lose a quarter of their patience and you try again.</li>
        <li>Keep the queue under {{ PUB_MAX_OPEN_ORDERS }}. If an eleventh punter arrives, the pub is rammed.</li>
        <li>Your first shift each day is the daily rush everyone shares. Sign in to post your score and play again.</li>
      </ul>
      <button type="button" class="start-btn" @click="startShift">Start shift</button>
      <p v-if="stats.played > 0" class="muted meta-line">
        Best takings: {{ formatPounds(stats.bestTakingsPence) }} · Streak: {{ streak }}
        {{ streak === 1 ? 'day' : 'days' }}
      </p>
    </section>

    <template v-else-if="status === 'playing' || status === 'paused'">
      <div class="hud" aria-label="Shift status">
        <span class="hud-stat">⏱ {{ formatShiftTime(elapsedMs) }}</span>
        <span class="hud-stat">🍻 {{ ordersServed }} served</span>
        <span class="queue-pill" :class="queueSeverity">
          Queue {{ openOrders.length }}/{{ PUB_MAX_OPEN_ORDERS }}
        </span>
      </div>

      <section class="orders-panel" aria-label="Orders">
        <p v-if="status === 'paused'" class="paused-banner" role="status">Shift paused while you were away.</p>
        <div class="tickets">
          <button
            v-for="customer in openOrders"
            :key="customer.id"
            type="button"
            class="ticket secondary"
            :class="{
              selected: customer.id === selectedOrder?.id,
              wrong: customer.wrongFlash > 0,
              furious: customer.mood === 'furious',
            }"
            :aria-pressed="customer.id === selectedOrder?.id"
            @click="selectCustomerById(customer.id)"
          >
            <span class="ticket-top">
              <span class="ticket-head">
                <span class="badge">
                  {{ ARCHETYPE_BADGE[customer.archetype].icon }} #{{ customer.id }}
                  {{ ARCHETYPE_BADGE[customer.archetype].label }}
                </span>
                <span v-if="customer.mood === 'furious'" class="mood-flag" aria-label="Furious">🤬</span>
                <span v-else-if="customer.mood === 'impatient'" class="mood-flag" aria-label="Impatient">😤</span>
              </span>
              <span class="patience-track" aria-hidden="true">
                <span
                  class="patience-fill"
                  :class="customer.mood"
                  :style="{ width: `${Math.round(customer.patience * 100)}%` }"
                />
              </span>
            </span>
            <span class="ticket-lines">
              <span v-for="line in customer.order.lines" :key="line.drink.id" class="line">
                <span class="drink-name">{{ line.quantity }} × {{ line.drink.name }}</span>
                <span class="drink-price">
                  {{ line.quantity > 1 ? `${formatPounds(line.drink.pence)} each` : formatPounds(line.drink.pence) }}
                </span>
              </span>
            </span>
          </button>
          <p v-if="!openOrders.length" class="muted empty-queue">Quiet bar. Next thirsty punter any second.</p>
        </div>
      </section>

      <p class="feedback" :class="feedbackTone" aria-live="polite">{{ feedback }}</p>

      <div class="till-wrap">
        <TillKeypad v-model="entry" :disabled="status !== 'playing' || !selectedOrder" @serve="handleServe" />
      </div>
    </template>

    <section v-else class="card results" aria-label="Shift summary">
      <p v-if="isReplay" class="eyebrow">Bonus shift · Random rush</p>
      <p v-else class="eyebrow">Shift #{{ shiftNumber }} · {{ dateLabel }}</p>
      <h1>{{ resultHeading }}</h1>
      <p class="muted">{{ resultBlurb }}</p>

      <div class="hero-takings">
        <span class="hero-label">Total takings</span>
        <strong class="hero-amount">{{ formatPounds(takingsPence) }}</strong>
      </div>

      <dl class="breakdown">
        <div>
          <dt>Orders</dt>
          <dd>{{ formatPounds(ordersPence) }}</dd>
        </div>
        <div>
          <dt>Tips</dt>
          <dd>{{ formatPounds(tipsPence) }}</dd>
        </div>
        <div>
          <dt>Rounds</dt>
          <dd>{{ ordersServed }}</dd>
        </div>
        <div>
          <dt>Lasted</dt>
          <dd>{{ formatShiftTime(elapsedMs) }}</dd>
        </div>
      </dl>

      <dl class="personal-stats">
        <div>
          <dt>Shifts</dt>
          <dd>{{ stats.played }}</dd>
        </div>
        <div>
          <dt>Best</dt>
          <dd>{{ formatPounds(stats.bestTakingsPence) }}</dd>
        </div>
        <div>
          <dt>Streak</dt>
          <dd>{{ streak }}</dd>
        </div>
        <div>
          <dt>Best streak</dt>
          <dd>{{ stats.bestStreak }}</dd>
        </div>
      </dl>

      <div class="result-actions">
        <button type="button" class="play-again-btn" :disabled="signingIn" @click="handlePlayAgain">
          {{ signingIn ? 'Signing in…' : 'Play again' }}
        </button>
        <p v-if="signedIn === false" class="muted play-again-note">
          Sign in to post today’s score and play random shifts.
        </p>
        <p v-if="signInError" class="sign-in-error" role="alert">{{ signInError }}</p>
      </div>

      <textarea
        id="pub-share-text"
        class="share-box"
        readonly
        :rows="shareText.split('\n').length"
        :value="shareText"
        aria-label="Shareable shift summary"
      />
      <button type="button" class="secondary" @click="copyScore">Copy score</button>
      <p class="copied" aria-live="polite">{{ copied }}</p>
      <p class="muted next-shift">Next daily shift in {{ untilNext }} (midnight UK time).</p>
    </section>
    <PubLeaderboard
      v-if="status === 'gameover'"
      :date="date"
      :signed-in="signedIn"
      @sign-in="handleSignIn"
      @auth-expired="signedIn = false"
    />
  </main>
</template>

<style scoped>
.pub {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.6rem;
  padding: 0.75rem;
}
.pub.active {
  height: 100dvh;
  width: 100%;
  max-width: 34rem;
  margin: 0 auto;
  overflow: hidden;
  padding: 0.4rem 0.65rem;
  gap: 0.35rem 0.5rem;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  grid-template-rows: auto clamp(5.75rem, 17dvh, 10rem) minmax(0, 1fr) auto auto;
  grid-template-areas:
    'top top'
    'scene hud'
    'orders orders'
    'feedback feedback'
    'till till';
}
.pub.active .top {
  grid-area: top;
}
.pub.active .scene-wrap {
  grid-area: scene;
  container-type: size;
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}
.pub.active .scene-wrap :deep(.scene) {
  width: min(100cqw, calc(100cqh * 4 / 3));
  height: min(100cqh, calc(100cqw * 3 / 4));
}
.pub.active .hud {
  grid-area: hud;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  gap: 0.3rem;
  padding: 0.35rem 0.5rem;
  border-radius: 0.5rem;
  background: var(--card);
  border: 1px solid var(--line);
}
.pub.active .orders-panel {
  grid-area: orders;
}
.pub.active .feedback {
  grid-area: feedback;
}
.pub.active .till-wrap {
  grid-area: till;
  min-width: 0;
}
.scene-wrap {
  width: 100%;
}
.top {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.5rem;
}
.back {
  text-decoration: none;
  font-size: 0.95rem;
}
.title {
  font-size: 1.05rem;
}
.takings {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.eyebrow {
  margin: 0;
  font-size: 0.85rem;
  color: var(--muted);
}
.intro h1,
.results h1 {
  margin: 0.2rem 0 0.4rem;
  font-size: 1.35rem;
}
.rules {
  margin: 0.5rem 0 0.9rem;
  padding-left: 1.2rem;
  font-size: 0.92rem;
  display: grid;
  gap: 0.3rem;
}
.meta-line {
  margin: 0.65rem 0 0;
  font-size: 0.85rem;
  text-align: center;
}
.hud {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
}
.hud-stat {
  white-space: nowrap;
}
.queue-pill {
  padding: 0.12rem 0.45rem;
  border-radius: 999px;
  font-weight: 700;
  background: var(--bg);
  border: 1px solid var(--line);
  white-space: nowrap;
}
.queue-pill.warn {
  border-color: #d97706;
  color: #d97706;
}
.queue-pill.danger {
  border-color: var(--bad);
  color: var(--bad);
}
.orders-panel {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
.paused-banner {
  flex: 0 0 auto;
  margin: 0;
  padding: 0.35rem 0.65rem;
  border-radius: 0.5rem;
  background: var(--card);
  border: 1px solid var(--line);
  font-size: 0.84rem;
  text-align: center;
}
.tickets {
  display: flex;
  flex-direction: column;
  gap: 0.28rem;
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  padding: 0.1rem;
  -webkit-overflow-scrolling: touch;
}
.ticket {
  flex: 0 0 auto;
  width: 100%;
  min-height: 0;
  display: grid;
  align-content: start;
  gap: 0.16rem;
  padding: 0.35rem 0.55rem;
  font-size: 0.82rem;
  font-weight: 400;
  text-align: left;
  transition: transform 0.1s ease;
}
.ticket.selected {
  outline: 2.5px solid var(--accent);
  outline-offset: -2.5px;
}
.ticket.wrong {
  border-color: var(--bad);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--bad) 35%, transparent);
}
.ticket-top {
  display: grid;
  gap: 0.16rem;
  width: 100%;
}
.ticket-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.35rem;
  font-weight: 700;
  font-size: 0.78rem;
}
.badge {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mood-flag {
  flex: 0 0 auto;
}
.patience-track {
  display: block;
  width: 100%;
  height: 0.3rem;
  border-radius: 999px;
  background: var(--line);
  overflow: hidden;
}
.patience-fill {
  display: block;
  height: 100%;
  background: var(--good);
}
.patience-fill.impatient {
  background: #d97706;
}
.patience-fill.furious {
  background: var(--bad);
}
.ticket-lines {
  display: grid;
  gap: 0.1rem;
  width: 100%;
}
.line {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.4rem;
  line-height: 1.25;
}
.drink-name {
  min-width: 0;
}
.drink-price {
  flex: 0 0 auto;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.empty-queue {
  margin: auto;
  font-size: 0.9rem;
  text-align: center;
}
.feedback {
  min-height: 1.1rem;
  margin: 0;
  font-size: 0.82rem;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.feedback.good {
  color: var(--good);
  font-weight: 600;
}
.feedback.bad {
  color: var(--bad);
  font-weight: 600;
}

@media (max-width: 759px) {
  .ticket:not(.selected) {
    padding: 0.22rem 0.48rem;
    gap: 0.14rem;
  }
  .ticket:not(.selected) .ticket-top {
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }
  .ticket:not(.selected) .ticket-head {
    flex: 0 0 auto;
    font-size: 0.74rem;
  }
  .ticket:not(.selected) .patience-track {
    flex: 1 1 3rem;
    min-width: 2.5rem;
    height: 0.26rem;
  }
  .ticket:not(.selected) .ticket-lines {
    display: flex;
    flex-wrap: wrap;
    gap: 0.08rem 0.45rem;
    font-size: 0.72rem;
  }
  .ticket:not(.selected) .line {
    display: inline-flex;
    justify-content: flex-start;
    gap: 0.22rem;
    line-height: 1.2;
  }
  .ticket:not(.selected) .line:not(:last-child)::after {
    content: '·';
    margin-left: 0.22rem;
    color: var(--muted);
  }
}

@media (min-width: 760px) {
  .pub.active {
    max-width: min(84rem, calc(100dvh * 1.75));
    padding: 0.65rem 1rem;
    gap: 0.45rem 1rem;
    grid-template-columns: minmax(19rem, 0.92fr) minmax(0, 1.28fr);
    grid-template-rows: auto auto minmax(0, 1fr) auto auto;
    grid-template-areas:
      'top top'
      'scene hud'
      'scene orders'
      'feedback orders'
      'till orders';
  }
  .pub.active .hud {
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    padding: 0.3rem 0.65rem;
    font-size: 0.9rem;
  }
  .pub.active .tickets {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-content: start;
    gap: clamp(0.32rem, 0.8dvh, 0.55rem);
  }
  .pub.active .ticket {
    padding: clamp(0.28rem, 0.7dvh, 0.5rem) clamp(0.45rem, 0.9vw, 0.65rem);
    font-size: clamp(0.74rem, 1.35dvh, 0.86rem);
    gap: clamp(0.12rem, 0.3dvh, 0.2rem);
  }
  .pub.active .ticket-head {
    font-size: clamp(0.74rem, 1.3dvh, 0.84rem);
  }
  .pub.active .empty-queue {
    grid-column: 1 / -1;
  }

  .pub.ready {
    max-width: min(64rem, 100vw);
    min-height: 100dvh;
    align-content: center;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: 1rem 1.5rem;
    padding: 1rem 1.5rem;
  }
  .pub.ready .top {
    grid-column: 1 / -1;
  }
  .pub.ready .scene-wrap,
  .pub.ready .intro {
    align-self: center;
    margin: 0;
  }

  .pub.gameover {
    max-width: min(64rem, 100vw);
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 1rem 1.5rem;
    padding: 1rem 1.5rem;
    align-items: start;
  }
  .pub.gameover .top {
    grid-column: 1 / -1;
  }
  .pub.gameover .scene-wrap {
    grid-column: 1;
  }
  .pub.gameover .results {
    grid-column: 1;
    margin: 0;
  }
  .pub.gameover :deep(.pub-leaderboard) {
    grid-column: 2;
    grid-row: 2 / 4;
  }
}

@media (min-width: 1140px) and (max-height: 700px) {
  .pub.active .tickets {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
.hero-takings {
  display: grid;
  justify-items: center;
  padding: 0.75rem;
  margin: 0.65rem 0;
  border-radius: 0.65rem;
  background: #1a1210;
  color: #9be27a;
}
.hero-label {
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #c9b99b;
}
.hero-amount {
  font: 700 2rem/1.15 ui-monospace, monospace;
  font-variant-numeric: tabular-nums;
}
.breakdown,
.personal-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.35rem;
  margin: 0.65rem 0;
  text-align: center;
}
.breakdown dt,
.personal-stats dt {
  font-size: 0.75rem;
  color: var(--muted);
}
.breakdown dd,
.personal-stats dd {
  margin: 0.1rem 0 0;
  font-weight: 700;
  font-size: 0.92rem;
  font-variant-numeric: tabular-nums;
}
.personal-stats {
  padding-top: 0.6rem;
  border-top: 1px solid var(--line);
}
.result-actions {
  display: grid;
  gap: 0.35rem;
  margin-top: 0.75rem;
}
.play-again-note,
.sign-in-error {
  margin: 0;
  font-size: 0.82rem;
  text-align: center;
}
.sign-in-error {
  color: var(--bad);
}
.share-box {
  display: block;
  width: 100%;
  margin: 0.75rem 0 0.5rem;
  padding: 0.6rem;
  border-radius: 0.5rem;
  border: 1px solid var(--line);
  background: var(--bg);
  color: var(--ink);
  font: 0.85rem/1.45 ui-monospace, monospace;
  resize: none;
}
.copied {
  min-height: 1.25rem;
  margin: 0.4rem 0 0;
  font-size: 0.85rem;
  color: var(--good);
  text-align: center;
}
.next-shift {
  margin: 0.35rem 0 0;
  font-size: 0.82rem;
  text-align: center;
}
</style>
