<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  billsRight,
  formatMoney,
  gameLabel,
  gamePoints,
  generateGame,
  generateRandomAnalFriendsGame,
  isArchiveDate,
  londonDate,
  londonDateLabel,
  parseMoney,
  pointsPerBill,
  ROUNDS_PER_GAME,
  shareText,
  TIMERS,
  VENUES,
  type AnalFriendsScoreSubmission,
  type DailyGame,
} from '@day26/shared'
import AnalFriendsLeaderboard from './AnalFriendsLeaderboard.vue'
import BillReceipt from './BillReceipt.vue'
import PixelFriend from './PixelFriend.vue'
import PixelIcon from './PixelIcon.vue'
import ReactingFriend, { type Reaction } from './ReactingFriend.vue'
import type { Mood } from './sprite'
import { getAuth, returnToCurrentPage } from '../flash/auth'
import { savedName, saveName } from '../flash/storage'
import {
  addUnlocks,
  currentStreak,
  dayTimer,
  loadDay,
  loadStats,
  loadTimerChoice,
  loadUnlocks,
  loadVariant,
  recordResult,
  resetForTesting,
  saveDay,
  saveTimerChoice,
  type DayState,
} from './storage'

// ?play=2026-12-01 plays an archive game. In dev, ?date=2027-01-15 plays any day's game.
const params = new URLSearchParams(location.search)
const today = londonDate()
const playDate = params.get('play')
const archive = isArchiveDate(playDate, today) ? playDate : null
const devDate = import.meta.env.DEV ? params.get('date') : null
const date = archive ?? (devDate && /^\d{4}-\d{2}-\d{2}$/.test(devDate) ? devDate : today)
const variant = archive ? '' : loadVariant(date)
const dailyGame = generateGame(date, variant)
const money = (x: number) => formatMoney(x)
const home = import.meta.env.BASE_URL

const state = reactive<DayState>(loadDay(date) ?? { results: [], reviewing: false, timer: loadTimerChoice() })
const save = () => saveDay(date, state)
const stats = ref(loadStats())
const streak = computed(() => currentStreak(stats.value, date))

// Signed-in players can play unlimited random games after today's set daily puzzle, without touching daily state.
const replayGame = ref<DailyGame | null>(null)
const replayState = reactive<DayState>({ results: [], reviewing: false, timer: loadTimerChoice() })
const isReplay = computed(() => replayGame.value !== null)
const activeGame = computed(() => replayGame.value ?? dailyGame)
const activeState = computed(() => (isReplay.value ? replayState : state))
const saveActive = () => {
  if (!isReplay.value) save()
}

// Auth state & automatic leaderboard submission for today's set daily puzzle.
const signedIn = ref<boolean | null>(null)
const signingIn = ref(false)
const signInError = ref('')
const submittingScore = ref(false)
const submitError = ref('')
const boardReload = ref(0)
const dailyEligible = computed(() => !archive && !variant && date === today && state.results.length >= ROUNDS_PER_GAME)

async function autoSubmitDailyScore() {
  if (submittingScore.value || state.posted || !dailyEligible.value) return
  submittingScore.value = true
  submitError.value = ''
  try {
    const auth = await getAuth()
    const user = auth.getUser() as { id: string; firstName?: string | null; lastName?: string | null } | null
    if (!user) {
      signedIn.value = false
      return
    }
    const token = await auth.getAccessToken()
    const stored = savedName().trim()
    const fromUser = [user.firstName, user.lastName].filter(Boolean).join(' ').trim()
    const name = stored || fromUser || 'Player'
    const body: AnalFriendsScoreSubmission = {
      date,
      name,
      timer: dayTimer(state),
      results: state.results,
    }
    const res = await fetch(`${home}api/anal-friends/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    })
    if (res.status === 401) {
      signedIn.value = false
      return
    }
    // 409 means this account already posted today, which counts as on the board.
    if (!res.ok && res.status !== 409) {
      const result = await res.json().catch(() => null)
      throw new Error(result?.error ?? 'Couldn’t post your score. Try again.')
    }
    if (res.ok && !stored) saveName(name)
    state.posted = true
    save()
    boardReload.value++
  } catch (e) {
    submitError.value = e instanceof Error ? e.message : 'Couldn’t post your score. Try again.'
  } finally {
    submittingScore.value = false
  }
}

async function signIn(hash = '') {
  if (signingIn.value) return
  signingIn.value = true
  signInError.value = ''
  try {
    await (await getAuth()).signIn({ state: { returnTo: returnToCurrentPage(hash) } })
  } catch {
    signInError.value = 'Sign-in isn’t loading. Try again.'
  } finally {
    signingIn.value = false
  }
}

watch(
  [signedIn, dailyEligible],
  ([isSignedIn, eligible]) => {
    if (isSignedIn && eligible && !state.posted) {
      void autoSubmitDailyScore()
    }
  },
  { immediate: true },
)

// An archive game stays locked until it's paid for. Back from Stripe, ?paid= is checked with the Worker first.
const paidSession = archive ? params.get('paid') : null
const locked = ref(!!archive && !loadUnlocks().includes(archive) && !loadDay(archive))
const unlockError = ref('')
const unlockSignIn = ref(false)
async function confirmPayment() {
  if (!paidSession) return
  unlockError.value = ''
  unlockSignIn.value = false
  try {
    const auth = await getAuth()
    if (!auth.getUser()) {
      unlockSignIn.value = true
      return
    }
    const res = await fetch(`${home}api/anal-friends/archive/unlocks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.getAccessToken()}` },
      body: JSON.stringify({ sessionId: paidSession }),
    })
    const body = (await res.json().catch(() => null)) as { date?: string; dates?: string[]; error?: string } | null
    if (!res.ok || body?.date !== archive) throw new Error(body?.error ?? 'Couldn’t check that payment. Try again.')
    addUnlocks(body.dates ?? [archive])
    locked.value = false
    history.replaceState(null, '', `${location.pathname}?play=${archive}`)
  } catch (e) {
    unlockError.value = e instanceof Error ? e.message : 'Couldn’t check that payment. Try again.'
  }
}
const signInToUnlock = async () => (await getAuth()).signIn({ state: { returnTo: returnToCurrentPage() } })
onMounted(async () => {
  if (locked.value) void confirmPayment()
  try {
    signedIn.value = (await getAuth()).getUser() !== null
  } catch {
    signedIn.value = false
  }
})

const phase = computed(() => {
  if (locked.value) return 'locked'
  if (activeState.value.reviewing) return 'review'
  if (activeState.value.results.length >= ROUNDS_PER_GAME) return 'done'
  return activeState.value.roundStartedAt ? 'play' : 'intro'
})
const index = computed(() => Math.min(activeState.value.reviewing ? activeState.value.results.length - 1 : activeState.value.results.length, ROUNDS_PER_GAME - 1))
const round = computed(() => activeGame.value.rounds[index.value]!)
const venue = computed(() => VENUES[round.value.venue])
const isRight = (i: number) => activeState.value.results[i]?.answer === activeGame.value.rounds[i]?.answer
const score = computed(() => billsRight(activeGame.value, activeState.value.results))
const timer = computed(() => dayTimer(activeState.value))
const timed = computed(() => timer.value > 0)
const points = computed(() => gamePoints(activeGame.value, activeState.value.results, timer.value))
function chooseTimer(seconds: number) {
  if (activeState.value.results.length) return
  activeState.value.timer = seconds
  activeState.value.timed = undefined
  saveTimerChoice(seconds)
  saveActive()
}
const timerBlurb = computed(() => {
  const p = pointsPerBill(timer.value)
  const mood = timer.value <= 15 ? 'Absolute chaos.' : timer.value <= 30 ? 'Hard, but that’s the fun.' : 'Easy does it. A good warm up.'
  return `${mood} ${timer.value} seconds a bill, ${p} points each. Run out and it counts as wrong.`
})

/** The story, a line each, with friends' names picked out in bold. */
const storyLines = computed(() => {
  const names = round.value.friends.map((f) => f.name)
  const re = new RegExp(`\\b(${names.join('|')})\\b`, 'g')
  return round.value.story.map((line) => line.split(re).map((text) => ({ text, name: names.includes(text) })))
})

// Testing: five quick taps on the hidden spot under the total, or anywhere along the bottom of the score card, serve a new game.
let taps = 0
let lastTap = 0
function secretTap() {
  const t = Date.now()
  taps = t - lastTap < 2000 ? taps + 1 : 1
  lastTap = t
  if (taps < 5) return
  resetForTesting(date)
  location.reload()
}

// The clock: a 30 second countdown with the timer on, otherwise it just counts up.
const now = ref(Date.now())
let tick: number | undefined
onMounted(() => (tick = window.setInterval(() => (now.value = Date.now()), 200)))
onBeforeUnmount(() => window.clearInterval(tick))
const elapsed = computed(() => (activeState.value.roundStartedAt ? (now.value - activeState.value.roundStartedAt) / 1000 : 0))
const left = computed(() => Math.max(0, timer.value - elapsed.value))
const low = computed(() => left.value <= Math.min(10, timer.value / 3))
// Immediate, so coming back to a bill whose time already ran out counts it as timed out.
watch(
  left,
  (l) => {
    if (timed.value && phase.value === 'play' && l <= 0) finish(null)
  },
  { immediate: true },
)

const draft = ref('')
const error = ref('')
const input = ref<HTMLInputElement | null>(null)

function startRound() {
  activeState.value.reviewing = false
  activeState.value.roundStartedAt = Date.now()
  now.value = Date.now()
  draft.value = ''
  error.value = ''
  saveActive()
  window.scrollTo({ top: 0 })
  nextTick(() => input.value?.focus())
}

function finish(answer: number | null) {
  if (phase.value !== 'play') return
  const seconds = Math.round(elapsed.value * 10) / 10
  activeState.value.results.push({ answer, seconds: timed.value ? Math.min(timer.value, seconds) : seconds })
  activeState.value.roundStartedAt = undefined
  activeState.value.reviewing = true
  // Archive and random replay games don't touch the daily streak.
  if (activeState.value.results.length === ROUNDS_PER_GAME && !archive && !isReplay.value) {
    stats.value = recordResult(date, score.value === ROUNDS_PER_GAME)
  }
  saveActive()
  input.value?.blur()
  window.scrollTo({ top: 0 })
}

function submit() {
  const a = parseMoney(draft.value)
  if (a === null) {
    error.value = 'Type an amount, like 12.50'
    return
  }
  finish(a)
}

function next() {
  if (activeState.value.results.length >= ROUNDS_PER_GAME) {
    activeState.value.reviewing = false
    saveActive()
    window.scrollTo({ top: 0 })
  } else startRound()
}

function startReplay() {
  replayGame.value = generateRandomAnalFriendsGame()
  replayState.results = []
  replayState.reviewing = false
  replayState.roundStartedAt = undefined
  replayState.timer = loadTimerChoice()
  replayState.timed = undefined
  replayState.posted = undefined
  copied.value = ''
  startRound()
}

function handlePlayAgain() {
  if (signedIn.value) {
    startReplay()
  } else {
    void signIn()
  }
}

function backToDailyResults() {
  replayGame.value = null
  copied.value = ''
  window.scrollTo({ top: 0 })
}

// Moods: everyone waits during a bill, then cheers or sulks.
const moodOf = (): Mood => (phase.value === 'review' ? (isRight(index.value) ? 'happy' : 'sad') : 'neutral')
// Right: the whole table cheers. Wrong: whoever you were working out slams their head on the table
// (everyone does, for a whole-table question) and the rest wince.
function reactionOf(i: number): Reaction {
  if (phase.value !== 'review') return 'wait'
  if (isRight(index.value)) return 'cheer'
  return round.value.target === -1 || i === round.value.target ? 'doh' : 'wince'
}
/** The person the question is about reacts first, then the others round the table. */
function delayOf(i: number): number {
  const t = Math.max(0, round.value.target)
  return i === t ? 0 : 140 + ((i - t + round.value.friends.length) % round.value.friends.length) * 90
}
const reacting = computed(() => (phase.value === 'review' ? (isRight(index.value) ? 'cheer' : 'doh') : ''))
const last = computed(() => activeState.value.results[index.value])
const reviewTitle = computed(() => {
  if (!last.value) return ''
  if (isRight(index.value)) return pick(['Spot on!', 'Nailed it.', 'Bill settled!', 'Human calculator.'])
  return last.value.answer === null ? 'Time’s up!' : 'Not quite.'
})
function pick(a: string[]) {
  return a[Math.abs(index.value + activeGame.value.number) % a.length]!
}

// The end.
const share = computed(() => shareText(activeGame.value, activeState.value.results, timer.value))
const totalSeconds = computed(() => Math.round(activeState.value.results.reduce((a, r) => a + r.seconds, 0)))
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const verdict = computed(() => {
  const s = score.value
  if (s === 5) return 'Five for five. Your friends want you to do every bill forever now.'
  if (s === 4) return 'Four out of five. One friend is sending you a passive aggressive bank transfer.'
  if (s >= 2) return 'Some happy friends, some sulking ones. The maths muscle is waking up.'
  return 'Rough night. Your friends are paying by card from now on.'
})
const copied = ref('')
async function copy() {
  try {
    await navigator.clipboard.writeText(share.value)
    copied.value = 'Copied. Go and gloat.'
  } catch {
    ;(document.getElementById('share-text') as HTMLTextAreaElement | null)?.select()
    copied.value = 'Selected. Copy it from there.'
  }
}
const londonTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
const untilNext = computed(() => {
  const [h = 0, m = 0, s = 0] = londonTime.format(now.value).split(':').map(Number)
  const secs = 86400 - (h * 3600 + m * 60 + s)
  return `${Math.floor(secs / 3600)}:${String(Math.floor((secs % 3600) / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`
})
</script>

<template>
  <div class="af">
    <header class="top">
      <div class="bar">
        <button v-if="isReplay" class="back back-btn" type="button" @click="backToDailyResults">← Today’s results</button>
        <a v-else-if="archive" class="back" :href="`${home}anal-friends/`">← Today’s bills</a>
        <a v-else class="back" :href="home">← Rusty mental maths</a>
        <span v-if="streak" class="streak"><PixelIcon name="flame" /> {{ streak }}</span>
      </div>
      <h1 v-if="phase === 'intro' || phase === 'done'">Anal<br />Friends</h1>
      <p class="sub">
        <template v-if="isReplay">Random game · London</template>
        <template v-else>{{ gameLabel(activeGame.number) }} · <template v-if="archive">From the archive</template><template v-else>{{ londonDateLabel(date) }} · London</template></template>
      </p>
      <ol class="pips" aria-label="Progress">
        <li
          v-for="(r, i) in activeGame.rounds"
          :key="i"
          :class="{ now: i === activeState.results.length && phase === 'play', right: i < activeState.results.length && isRight(i), wrong: i < activeState.results.length && !isRight(i) }"
        >
          <PixelIcon :name="r.venue" />
        </li>
      </ol>
    </header>

    <!-- An archive game nobody's paid for yet on this device. -->
    <section v-if="phase === 'locked'" class="intro">
      <div class="card">
        <template v-if="paidSession">
          <h2>Thanks for the quid!</h2>
          <p v-if="unlockSignIn">Sign in with the account you paid with to open the bills.</p>
          <p v-else-if="!unlockError">Checking your payment with Stripe…</p>
          <p v-if="unlockError" class="err" role="alert">{{ unlockError }}</p>
          <button v-if="unlockSignIn" class="go" type="button" @click="signInToUnlock">Sign in</button>
          <button v-else-if="unlockError" class="go" type="button" @click="confirmPayment">Try again</button>
        </template>
        <template v-else>
          <h2>This one’s in the archive</h2>
          <p>Old bills are £1 a game. Finish today’s five and the score screen has a button for another game.</p>
          <a class="go" :href="`${home}anal-friends/`">Today’s bills</a>
        </template>
      </div>
    </section>

    <!-- Before the first bill. -->
    <section v-else-if="phase === 'intro'" class="intro">
      <div class="card">
        <h2>Five bills. One answer each.</h2>
        <ul>
          <li>Every friend has a quirk, and it changes what everyone else pays. Read the story first.</li>
          <li>Work out what one person owes, from that receipt only.</li>
          <li>Get it right and the table cheers. Get it wrong and they're gutted.</li>
          <li>Five new bills every midnight UK time. Same ones for everyone.</li>
        </ul>
      </div>
      <fieldset class="timers" :disabled="activeState.results.length > 0">
        <legend><PixelIcon name="clock" /> Timer</legend>
        <div class="timer-btns">
          <button
            v-for="t in TIMERS"
            :key="t.seconds"
            type="button"
            :aria-pressed="timer === t.seconds"
            @click="chooseTimer(t.seconds)"
          >
            <span class="level">{{ t.label }}</span>
            <strong>{{ t.seconds }}s</strong>
            <small>{{ t.points }} pts</small>
          </button>
        </div>
        <p class="timer-blurb">{{ timerBlurb }}</p>
      </fieldset>
      <p class="tonight">{{ archive ? 'The bills:' : 'Today:' }} <span v-for="(r, i) in activeGame.rounds" :key="i"><PixelIcon :name="r.venue" /> {{ VENUES[r.venue].name }}<template v-if="i < activeGame.rounds.length - 1">, </template></span></p>
      <button class="go" type="button" @click="startRound">
        {{ activeState.results.length ? `Next bill (${activeState.results.length + 1}/${ROUNDS_PER_GAME})` : 'Start' }}
      </button>
      <p class="hint">The clock only runs while a bill is on screen.</p>
    </section>

    <!-- A bill, or how it went. -->
    <section v-else-if="phase === 'play' || phase === 'review'" class="bill">
      <div class="bill-head">
        <h2><PixelIcon :name="round.venue" /> {{ venue.name }} <span class="of">{{ index + 1 }}/{{ ROUNDS_PER_GAME }}</span></h2>
        <span v-if="phase === 'play' && timed" class="secs" :class="{ low }">{{ Math.ceil(left) }}s</span>
        <span v-else-if="phase === 'play'" class="secs up">{{ clock(Math.floor(elapsed)) }}</span>
      </div>
      <div v-if="phase === 'play' && timed" class="timer" aria-hidden="true">
        <i :style="{ width: `${(left / timer) * 100}%` }" :class="{ low }"></i>
      </div>

      <div class="table" :class="reacting" :style="{ '--n': round.friends.length }">
        <div v-if="reacting === 'cheer'" class="sparkles" aria-hidden="true"><i v-for="n in 10" :key="n"></i></div>
        <div v-for="(f, i) in round.friends" :key="`${index}-${i}`" class="seat" :class="[moodOf(), { target: i === round.target }]">
          <span class="sit">
            <ReactingFriend class="sprite" :look="f.look" :party="!!f.birthday" :reaction="reactionOf(i)" :delay="delayOf(i)" />
            <span class="plank" aria-hidden="true"></span>
          </span>
          <span class="nm">{{ f.name }}<template v-if="f.birthday"> 🎂</template></span>
        </div>
      </div>

      <div class="story">
        <p v-for="(line, i) in storyLines" :key="i">
          <template v-for="(part, j) in line" :key="j"><strong v-if="part.name">{{ part.text }}</strong><template v-else>{{ part.text }}</template></template>
        </p>
      </div>

      <template v-if="phase === 'review' && last">
        <div class="verdict card" :class="isRight(index) ? 'good' : 'bad'">
          <h2>{{ reviewTitle }}</h2>
          <p>{{ round.question }}</p>
          <p v-if="last.answer !== null && !isRight(index)">You said {{ money(last.answer) }}.</p>
          <p class="answer">{{ money(round.answer) }}</p>
        </div>
        <div class="workings">
          <h3>The working</h3>
          <p v-for="(w, i) in round.working" :key="i">{{ w }}</p>
        </div>
        <button class="go" type="button" @click="next">
          {{ activeState.results.length >= ROUNDS_PER_GAME ? 'See your score' : `Next bill (${activeState.results.length + 1}/${ROUNDS_PER_GAME})` }}
        </button>
      </template>

      <BillReceipt :round="round" :date="isReplay ? today : date" :index="index" @secret="secretTap" />

      <form v-if="phase === 'play'" class="ask" @submit.prevent="submit">
        <label for="answer">{{ round.question }}</label>
        <div class="ask-row">
          <div class="field">
            <span class="cur">£</span>
            <input id="answer" ref="input" v-model="draft" inputmode="decimal" autocomplete="off" placeholder="0.00" enterkeyhint="go" />
          </div>
          <button class="settle" type="submit">Settle</button>
        </div>
        <p v-if="error" class="err" role="alert">{{ error }}</p>
      </form>
    </section>

    <!-- All five done. -->
    <section v-else class="done">
      <div class="card">
        <h2>{{ score }} out of {{ ROUNDS_PER_GAME }} bills right</h2>
        <p class="points">{{ points }} points<small v-if="timed"><PixelIcon name="clock" /> On the {{ timer }} second clock, {{ pointsPerBill(timer) }} a bill</small></p>
        <p>{{ verdict }}</p>
        <div v-for="(r, i) in activeGame.rounds" :key="i" class="res-row" :class="isRight(i) ? 'good' : 'bad'">
          <span class="res-name"
            ><PixelFriend class="mini" :look="(r.friends[r.target] ?? r.friends[0]!).look" :mood="isRight(i) ? 'happy' : 'sad'" :pose="isRight(i) ? 'up' : 'rest'" />
            <PixelIcon :name="r.venue" /> {{ r.place }}</span
          >
          <span class="res-q">{{ r.question }} {{ money(r.answer) }}</span>
          <span v-if="!isRight(i)" class="res-you">{{ activeState.results[i]?.answer == null ? 'Ran out of time' : `You said ${money(activeState.results[i]!.answer!)}` }}</span>
        </div>
        <p class="time">Total thinking time {{ clock(totalSeconds) }}</p>
        <button class="go" type="button" :disabled="signingIn || signedIn === null" @click="handlePlayAgain">
          {{ signingIn ? 'Opening sign-in…' : 'Play again' }}
        </button>
        <p v-if="signedIn === false" class="play-again-note">Sign in to submit today’s score &amp; play unlimited random games.</p>
        <p v-if="signInError" class="err" role="alert">{{ signInError }}</p>
        <button v-if="isReplay" class="go secondary" type="button" @click="backToDailyResults">Today’s results &amp; leaderboard</button>
        <div class="slip">
          <p class="slip-head" aria-hidden="true">FOR THE GROUP CHAT</p>
          <textarea id="share-text" class="share" readonly :value="share" aria-label="Share text"></textarea>
        </div>
        <button class="go secondary" type="button" @click="copy">Copy result</button>
        <p class="copied" aria-live="polite">{{ copied }}</p>
        <dl class="stats">
          <div><dt>Played</dt><dd>{{ stats.played }}</dd></div>
          <div><dt>5 for 5</dt><dd>{{ stats.perfect }}</dd></div>
          <div><dt>Streak</dt><dd>{{ streak }}</dd></div>
          <div><dt>Best</dt><dd>{{ stats.best }}</dd></div>
        </dl>
        <p class="next">
          {{ isReplay ? 'Random games don’t count towards your streak or today’s leaderboard.' : archive ? 'Archive games don’t count towards your streak.' : '' }}
          New bills in {{ untilNext }} (midnight UK time).
        </p>
        <button class="secret" type="button" tabindex="-1" aria-hidden="true" @click="secretTap"></button>
      </div>
      <AnalFriendsLeaderboard
        v-if="!archive && !isReplay"
        :date="date"
        :eligible="!variant && date === today"
        :posted="!!state.posted"
        :signed-in="signedIn"
        :submitting="submittingScore"
        :submit-error="submitError"
        :reload-key="boardReload"
        @sign-in="signIn('#leaderboard')"
        @retry-submit="autoSubmitDailyScore"
      />
    </section>
  </div>
</template>

<style>
:root {
  /* Burger-joint diner: bright red, white and yellow. Kept well away from Pub Maths' wood and burgundy. */
  color-scheme: light;
  --red: #d62128;
  --red-dark: #a8141b;
  --accent: var(--red);
  --wall: #ffffff;
  --wall-2: #f4f1ec;
  --panel: #ffffff;
  --ink: #1e1e1e;
  --muted: #5f5f5f;
  --mustard: #ffc72c;
  --mustard-ink: var(--red-dark);
  --line: #1e1e1e;
  --wood: var(--red);
  --wood-dark: var(--red-dark);
  --wood-light: #ff5a5f;
  --paper: #ffffff;
  --print: #4d4d52;
  --happy: #23803a;
  --sad: #1f5fbf;
  --alarm: #d62128;
}
html,
body {
  margin: 0;
}
body {
  /* Red pinstripes across the top, a strip of checkerboard diner floor along the bottom. */
  min-height: 100vh;
  background:
    linear-gradient(var(--red) 0 10px, #fff 10px 14px, var(--red) 14px 17px, transparent 17px) top / 100% 17px no-repeat,
    conic-gradient(var(--red) 25%, #fff 0 50%, var(--red) 0 75%, #fff 0) left bottom / 24px 24px repeat-x,
    var(--wall);
  color: var(--ink);
  font-family: 'VT323', ui-monospace, monospace;
  font-size: 21px;
  line-height: 1.25;
  overflow-x: clip;
}
*,
*::before,
*::after {
  box-sizing: border-box;
  min-width: 0;
}
</style>

<style scoped>
.af {
  max-width: 560px;
  margin: 0 auto;
  padding: 26px max(16px, env(safe-area-inset-right)) 40px max(16px, env(safe-area-inset-left));
}
h1,
h2,
.go,
.settle,
.secs {
  font-family: 'Press Start 2P', ui-monospace, monospace;
}
h1 {
  font-size: clamp(28px, 8vw, 40px);
  line-height: 1.15;
  margin: 10px 0;
  color: var(--accent);
  text-shadow: 3px 3px 0 var(--mustard);
}
h2 {
  font-size: 13px;
  line-height: 1.5;
  margin: 0 0 8px;
  color: var(--accent);
}
p {
  margin: 0 0 6px;
}
.bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.back {
  color: var(--muted);
  text-decoration: none;
}
.back-btn {
  padding: 0;
  border: 0;
  background: transparent;
  font: inherit;
  cursor: pointer;
}
.streak {
  color: var(--accent);
}
.sub {
  color: var(--muted);
  margin: 2px 0 10px;
}
.pips {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
  list-style: none;
  padding: 0;
  margin: 0;
}
.pips li {
  display: grid;
  place-items: center;
  height: 36px;
  background: var(--wall-2);
  border: 3px solid var(--line);
  font-size: 18px;
  opacity: 0.6;
}
.pips .px-icon {
  width: 24px;
  height: 24px;
}
.pips li.now {
  opacity: 1;
  border-color: var(--mustard);
}
.pips li.right {
  opacity: 1;
  background: #2f6b3a;
}
.pips li.wrong {
  opacity: 1;
  background: #2c4f78;
}

.card {
  background: var(--panel);
  border: 3px solid var(--line);
  box-shadow: 4px 4px 0 var(--line);
  padding: 14px;
  margin: 14px 0;
}
.card ul {
  margin: 0;
  padding-left: 20px;
}
.card li {
  margin: 4px 0;
}
.tonight {
  margin-top: 18px;
  color: var(--muted);
}
.timers {
  margin: 14px 0 0;
  padding: 12px 14px;
  border: 3px solid var(--line);
  background: var(--panel);
  box-shadow: 4px 4px 0 var(--line);
  min-width: 0;
}
.timers legend {
  float: left;
  width: 100%;
  margin-bottom: 10px;
  padding: 0;
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 12px;
}
.timer-btns {
  clear: both;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
.timer-btns button {
  position: relative;
  display: grid;
  gap: 2px;
  justify-items: center;
  min-height: 72px;
  padding: 8px 0;
  border: 3px solid var(--line);
  background: var(--wall-2);
  color: var(--ink);
  font: inherit;
  cursor: pointer;
}
.timer-btns strong {
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 11px;
  font-weight: normal;
}
.level {
  font-size: 15px;
  color: var(--muted);
  line-height: 1;
}
.timer-btns button[aria-pressed='true'] .level {
  color: var(--mustard-ink);
}
.timer-btns small {
  color: var(--muted);
  font-size: 15px;
}
.timer-btns button[aria-pressed='true'] {
  background: var(--mustard);
  color: var(--mustard-ink);
  box-shadow: inset 0 -3px 0 rgba(0, 0, 0, 0.25);
}
.timer-btns button[aria-pressed='true'] small {
  color: var(--mustard-ink);
}
.timer-btns button:focus-visible {
  outline: 3px solid var(--ink);
  outline-offset: 2px;
}
.timers:disabled button {
  cursor: default;
}
.timers:disabled button[aria-pressed='false'] {
  opacity: 0.5;
}
.timer-blurb {
  margin: 10px 0 0;
  color: var(--muted);
  font-size: 17px;
  line-height: 1.25;
}
.done .card {
  position: relative;
}
/* The hidden reset for testing. Invisible, but it still takes taps. */
.secret {
  position: absolute;
  left: 0;
  bottom: 0;
  width: 56px;
  height: 56px;
  padding: 0;
  border: 0;
  background: transparent;
  opacity: 0;
  -webkit-tap-highlight-color: transparent;
}
/* On the score card it's the whole bottom strip, over the "New bills in" line, so it's easy to find. */
.done .secret {
  right: 0;
  width: auto;
  height: 76px;
}
.points {
  font-family: 'Press Start 2P', ui-monospace, monospace;
  color: var(--accent);
  font-size: 13px;
}
.points small {
  display: block;
  margin-top: 4px;
  font-family: 'VT323', ui-monospace, monospace;
  font-size: 18px;
  color: var(--muted);
}
.hint {
  text-align: center;
  color: var(--muted);
  margin-top: 10px;
}
.go {
  display: block;
  width: 100%;
  min-height: 56px;
  margin-top: 12px;
  border: 3px solid var(--line);
  background: var(--mustard);
  color: var(--mustard-ink);
  font-size: 13px;
  box-shadow: 4px 4px 0 var(--line);
  cursor: pointer;
}
.go.secondary {
  background: var(--wall-2);
  color: var(--ink);
}
.go:disabled {
  opacity: 0.6;
  cursor: default;
}
.play-again-note {
  margin-top: 8px;
  text-align: center;
  color: var(--muted);
  font-size: 18px;
}
a.go {
  display: grid;
  place-items: center;
  text-decoration: none;
  text-align: center;
}
.go:active,
.settle:active {
  transform: translate(3px, 3px);
  box-shadow: 1px 1px 0 var(--line);
}
.go:focus-visible,
.settle:focus-visible {
  outline: 3px solid var(--ink);
  outline-offset: 2px;
}

/* A bill. */
.bill-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 14px;
}
.bill-head h2 {
  margin: 0;
  font-size: 14px;
}
.of {
  color: var(--muted);
  font-size: 11px;
}
.secs {
  font-size: 16px;
  color: var(--ink);
}
.secs.low {
  color: var(--alarm);
}
.timer {
  height: 12px;
  margin-top: 8px;
  background: var(--wall-2);
  border: 3px solid var(--line);
}
.timer i {
  display: block;
  height: 100%;
  background: var(--mustard);
  transition: width 0.2s linear;
}
.timer i.low {
  background: var(--alarm);
}
.table {
  display: grid;
  grid-template-columns: repeat(var(--n), minmax(0, 1fr));
  margin: 12px -4px 0;
}
.seat {
  display: grid;
  justify-items: center;
  text-align: center;
}
/* The diner: a red vinyl booth behind each friend, a white formica table with a chrome edge,
   and a red and white checkerboard floor under it. */
.sit {
  position: relative;
  display: block;
  width: 100%;
  height: 92px;
}
.sit::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 2px;
  bottom: 34px;
  background:
    linear-gradient(transparent 0 9px, #fff 9px 12px, transparent 12px),
    var(--red);
  border-top: 3px solid var(--red-dark);
  border-right: 2px solid var(--red-dark);
}
.sprite {
  position: absolute;
  left: 50%;
  bottom: 30px;
  width: 56px;
  height: 62px;
  transform: translateX(-50%);
}
.plank {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 14px;
  height: 18px;
  background: linear-gradient(#fff 0 12px, #c9ced6 12px 15px, #8a9099 15px);
}
.sit::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 14px;
  background: conic-gradient(var(--red) 25%, #fff 0 50%, var(--red) 0 75%, #fff 0) 0 0 / 14px 14px;
}
.nm {
  margin-top: 2px;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.seat.target .nm {
  color: var(--accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.seat.happy .nm {
  color: var(--happy);
}
.seat.sad .nm {
  color: var(--sad);
}
/* Wrong answer: the table jumps when the head hits it. Timed to the slam in ReactingFriend. */
.table {
  position: relative;
}
.table.doh .plank {
  animation: thud 0.24s steps(2) 0.26s 1;
}
@keyframes thud {
  0%,
  100% {
    transform: none;
  }
  33% {
    transform: translate(-3px, 3px);
  }
  66% {
    transform: translate(3px, -1px);
  }
}
/* Right answer: pixel sparkles pop over the table. */
.sparkles {
  position: absolute;
  inset: -6px 0 auto;
  height: 70px;
  pointer-events: none;
}
.sparkles i {
  position: absolute;
  width: 6px;
  height: 6px;
  background: var(--mustard);
  box-shadow:
    6px 0 0 var(--mustard),
    -6px 0 0 var(--mustard),
    0 6px 0 var(--mustard),
    0 -6px 0 var(--mustard);
  opacity: 0;
  animation: sparkle 0.6s steps(3) 1 both;
}
.sparkles i:nth-child(1) { left: 8%; top: 30px; animation-delay: 0.15s; }
.sparkles i:nth-child(2) { left: 22%; top: 6px; animation-delay: 0.3s; }
.sparkles i:nth-child(3) { left: 35%; top: 40px; animation-delay: 0.2s; background: var(--ink); }
.sparkles i:nth-child(4) { left: 48%; top: 10px; animation-delay: 0.4s; }
.sparkles i:nth-child(5) { left: 60%; top: 34px; animation-delay: 0.25s; }
.sparkles i:nth-child(6) { left: 72%; top: 4px; animation-delay: 0.5s; }
.sparkles i:nth-child(7) { left: 86%; top: 28px; animation-delay: 0.35s; }
.sparkles i:nth-child(8) { left: 14%; top: 54px; animation-delay: 0.55s; }
.sparkles i:nth-child(9) { left: 54%; top: 56px; animation-delay: 0.6s; }
.sparkles i:nth-child(10) { left: 92%; top: 50px; animation-delay: 0.45s; }
@keyframes sparkle {
  0% {
    opacity: 0;
    transform: scale(0.3);
  }
  40% {
    opacity: 1;
    transform: scale(1);
  }
  100% {
    opacity: 0;
    transform: scale(0.5) translateY(-10px);
  }
}
.res-name .mini {
  width: 28px;
  height: 31px;
  vertical-align: middle;
}
@media (prefers-reduced-motion: reduce) {
  .table .plank {
    animation: none !important;
  }
  .sparkles {
    display: none;
  }
  .timer i {
    transition: none;
  }
}
.story {
  margin: 14px 0;
  padding: 12px 14px 12px 12px;
  background: var(--paper);
  color: var(--ink);
  border: 3px solid var(--line);
  border-left: 8px solid var(--mustard);
  box-shadow: 4px 4px 0 var(--line);
  font-size: 22px;
  line-height: 1.25;
}
/* Each rule on its own line with a marker, so the second one isn't missed. */
.story p {
  position: relative;
  margin: 0 0 8px;
  padding-left: 20px;
}
.story p::before {
  content: '▸';
  position: absolute;
  left: 0;
  color: var(--red);
}
.story p:last-child {
  margin: 0;
}
.story strong {
  font-weight: normal;
  color: #000;
  background: linear-gradient(transparent 60%, rgba(255, 200, 69, 0.6) 60%);
}

/* The question stays at the bottom of the screen while you read the receipt. */
.ask {
  position: sticky;
  bottom: 0;
  margin: 0 -16px;
  padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
  background: var(--red);
  border-top: 3px solid var(--line);
}
.ask label {
  display: block;
  font-size: 23px;
  color: #fff;
  margin-bottom: 6px;
}
.ask-row {
  display: flex;
  gap: 8px;
}
.field {
  flex: 1;
  display: flex;
  align-items: center;
  background: var(--paper);
  border: 3px solid var(--line);
}
.field:focus-within {
  outline: 3px solid var(--mustard);
}
.cur {
  font-family: 'IBM Plex Mono', ui-monospace, monospace;
  font-size: 22px;
  padding-left: 10px;
  color: #222;
}
.field input {
  flex: 1;
  width: 100%;
  border: 0;
  background: transparent;
  font-family: 'IBM Plex Mono', ui-monospace, monospace;
  font-size: 24px;
  padding: 8px;
  min-height: 52px;
  color: #1e1e22;
  outline: none;
}
.settle {
  flex: none;
  min-width: 96px;
  border: 3px solid var(--line);
  background: var(--mustard);
  color: var(--mustard-ink);
  font-size: 12px;
  box-shadow: 3px 3px 0 var(--line);
  cursor: pointer;
}
.err {
  color: var(--alarm);
  margin: 6px 0 0;
}
.ask .err {
  color: #fff;
}

/* How it went. */
.verdict.good {
  border-color: #1d4a26;
  background: #2f6b3a;
  color: #fff;
}
.verdict.bad {
  background: #2c4f78;
  border-color: #142a44;
  color: #fff;
}
.verdict h2 {
  color: #fff;
  font-size: 15px;
}
.answer {
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 22px;
  margin: 8px 0 0;
}
.workings {
  background: var(--paper);
  color: var(--print);
  font-family: 'IBM Plex Mono', ui-monospace, monospace;
  font-size: 15px;
  line-height: 1.5;
  padding: 14px 18px;
  border: 2px dashed #b9b9bd;
}
.workings h3 {
  font-size: 13px;
  font-weight: 600;
  margin: 0 0 4px;
  color: #2f2f33;
}
.workings p {
  margin: 0;
  overflow-wrap: anywhere;
}
.workings p:last-child {
  font-weight: 600;
  color: #1f1f22;
}

/* The end. */
.res-row {
  display: grid;
  gap: 0 12px;
  padding: 8px 0;
  border-top: 2px dashed rgba(0, 0, 0, 0.35);
}
.res-name {
  font-size: 23px;
}
.res-q {
  color: var(--muted);
}
.res-you {
  color: var(--sad);
}
.time {
  margin-top: 10px;
  color: var(--muted);
}
/* The share text, printed on a little torn-off receipt slip on a red tray, like the bills. */
.slip {
  margin-top: 14px;
  padding: 10px;
  background: var(--red);
  border: 3px solid var(--line);
  box-shadow: inset 0 0 0 3px var(--red-dark);
}
.slip-head,
.share {
  --zig: 7px;
  display: block;
  width: 100%;
  margin: 0;
  background: var(--paper);
  color: var(--print);
  font-family: 'IBM Plex Mono', ui-monospace, monospace;
}
.slip-head {
  padding: calc(var(--zig) + 8px) 14px 6px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-align: center;
  border-bottom: 2px dashed #b9b9bd;
  mask: conic-gradient(from 135deg at top, #0000, #000 1deg 89deg, #0000 90deg) top / calc(2 * var(--zig)) 51% repeat-x,
    linear-gradient(#000 0 0) bottom / 100% 51% no-repeat;
}
.share {
  resize: none;
  border: 0;
  font-size: 15px;
  line-height: 1.5;
  padding: 8px 14px calc(var(--zig) + 10px);
  field-sizing: content;
  min-height: 4.5em;
  mask: conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / calc(2 * var(--zig)) 51% repeat-x,
    linear-gradient(#000 0 0) top / 100% 51% no-repeat;
}
.share:focus {
  outline: none;
}
.copied {
  min-height: 1em;
  color: var(--happy);
  margin: 6px 0 0;
}
.stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  text-align: center;
  margin: 8px 0;
}
.stats dt {
  color: var(--muted);
  font-size: 18px;
}
.stats dd {
  margin: 0;
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 16px;
  color: var(--accent);
}
.next {
  color: var(--muted);
}
</style>
