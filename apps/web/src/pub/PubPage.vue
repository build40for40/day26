<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  PUB_MAX_OPEN_ORDERS,
  MAX_PUB_SCORE_EVENTS,
  type PubScoreEvent,
  PubGame,
  formatPounds,
  formatShiftTime,
  londonDate,
  londonDateLabel,
  pubShareText,
  pubShiftNumber,
  type PubActiveCustomer,
  type PubGameStatus,
} from '@day26/shared'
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

const game = new PubGame(date)
const stats = ref(loadPubStats())
const streak = computed(() => currentPubStreak(stats.value, date))

const status = ref<PubGameStatus>('ready')
const elapsedMs = ref(0)
const ordersPence = ref(0)
const tipsPence = ref(0)
const takingsPence = computed(() => ordersPence.value + tipsPence.value)
const ordersServed = ref(0)
const abandoned = ref(false)
const openOrders = ref<PubActiveCustomer[]>([])
const selectedId = ref<number | null>(null)
const sceneState = ref<PubSceneState>(game.sceneState)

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

function finishShift() {
  stopLoop()
  stats.value = recordPubResult(date, {
    takingsPence: game.takingsPence,
    ordersServed: game.ordersServed,
  })
  savePubDay(date, buildDaySnapshot(true, false, true))
  syncFromGame()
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
  if (dt > 0 && scoreEvents.length <= MAX_PUB_SCORE_EVENTS) scoreEvents.push(dt)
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
  if (order && scoreEvents.length <= MAX_PUB_SCORE_EVENTS) scoreEvents.push([order.id, pence])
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
  savePubDay(date, buildDaySnapshot(false))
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
      savePubDay(date, buildDaySnapshot(false))
      syncFromGame()
    }
  } else if (game.status === 'paused') {
    game.resume()
    syncFromGame()
    scheduleFrame()
  }
}

function onPageHide() {
  if (game.status === 'playing' || game.status === 'paused') {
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
})

onBeforeUnmount(() => {
  stopLoop()
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('pagehide', onPageHide)
  if (clockInterval !== undefined) window.clearInterval(clockInterval)
})
</script>

<template>
  <main class="pub" :class="{ active: status === 'playing' || status === 'paused' }">
    <header class="top">
      <a class="back" :href="home">← All games</a>
      <strong class="title">Overflow</strong>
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
        <li>One shift a day, the same rush for everyone. Reloading mid shift counts as your go.</li>
      </ul>
      <button type="button" class="start-btn" @click="startShift">Start shift</button>
      <p v-if="stats.played > 0" class="muted meta-line">
        Best takings: {{ formatPounds(stats.bestTakingsPence) }} · Streak: {{ streak }}
        {{ streak === 1 ? 'day' : 'days' }}
      </p>
    </section>

    <template v-else-if="status === 'playing' || status === 'paused'">
      <div class="hud" aria-label="Shift status">
        <span>⏱ {{ formatShiftTime(elapsedMs) }}</span>
        <span>🍻 {{ ordersServed }} served</span>
        <span class="queue-pill" :class="queueSeverity">
          Queue {{ openOrders.length }}/{{ PUB_MAX_OPEN_ORDERS }}
        </span>
      </div>

      <p v-if="status === 'paused'" class="paused-banner" role="status">Shift paused while you were away.</p>

      <section class="tickets" aria-label="Orders">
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
          <span v-for="line in customer.order.lines" :key="line.drink.id" class="line">
            <span class="drink-name">{{ line.quantity }} × {{ line.drink.name }}</span>
            <span class="drink-price">
              {{ line.quantity > 1 ? `${formatPounds(line.drink.pence)} each` : formatPounds(line.drink.pence) }}
            </span>
          </span>
        </button>
        <p v-if="!openOrders.length" class="muted empty-queue">Quiet bar. Next thirsty punter any second.</p>
      </section>

      <p class="feedback" :class="feedbackTone" aria-live="polite">{{ feedback }}</p>

      <TillKeypad v-model="entry" :disabled="status !== 'playing' || !selectedOrder" @serve="handleServe" />
    </template>

    <section v-else class="card results" aria-label="Shift summary">
      <p class="eyebrow">Shift #{{ shiftNumber }} · {{ dateLabel }}</p>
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

      <textarea
        id="pub-share-text"
        class="share-box"
        readonly
        :rows="shareText.split('\n').length"
        :value="shareText"
        aria-label="Shareable shift summary"
      />
      <button type="button" @click="copyScore">Copy score</button>
      <p class="copied" aria-live="polite">{{ copied }}</p>
      <p class="muted next-shift">Next shift in {{ untilNext }} (midnight UK time).</p>
    </section>
    <PubLeaderboard v-if="status === 'gameover'" :date="date" />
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
  gap: 0.4rem;
  padding: 0.5rem 0.75rem;
}
.scene-wrap {
  width: 100%;
}
@media (max-height: 860px) {
  .pub.active .scene-wrap {
    max-width: 18.5rem;
    margin: 0 auto;
  }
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
  font-size: 0.88rem;
  font-variant-numeric: tabular-nums;
}
.queue-pill {
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
  font-weight: 700;
  background: var(--card);
  border: 1px solid var(--line);
}
.queue-pill.warn {
  border-color: #d97706;
  color: #d97706;
}
.queue-pill.danger {
  border-color: var(--bad);
  color: var(--bad);
}
.paused-banner {
  margin: 0;
  padding: 0.45rem 0.7rem;
  border-radius: 0.5rem;
  background: var(--card);
  border: 1px solid var(--line);
  font-size: 0.88rem;
  text-align: center;
}
.tickets {
  display: flex;
  gap: 0.5rem;
  min-width: 0;
  max-width: 100%;
  overflow-x: auto;
  min-height: 5.2rem;
  padding: 0.1rem 0.05rem 0.2rem;
  -webkit-overflow-scrolling: touch;
}
.ticket {
  flex: 0 0 auto;
  width: 12.25rem;
  min-height: 0;
  display: grid;
  align-content: start;
  gap: 0.18rem;
  padding: 0.35rem 0.55rem;
  font-size: 0.8rem;
  font-weight: 400;
  text-align: left;
  transition: transform 0.1s ease;
}
.ticket.selected {
  outline: 3px solid var(--accent);
  outline-offset: -3px;
}
.ticket.wrong {
  border-color: var(--bad);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--bad) 35%, transparent);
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
.line {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.4rem;
  line-height: 1.3;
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
  margin: auto 0;
  font-size: 0.9rem;
}
.feedback {
  min-height: 1.15rem;
  margin: 0;
  font-size: 0.84rem;
  color: var(--muted);
}
.feedback.good {
  color: var(--good);
  font-weight: 600;
}
.feedback.bad {
  color: var(--bad);
  font-weight: 600;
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
