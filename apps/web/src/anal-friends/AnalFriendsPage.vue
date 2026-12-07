<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  BADGES,
  formatMoney,
  generateDinner,
  londonDate,
  londonDateLabel,
  marks,
  parseMoney,
  ruleFor,
  shareText,
} from '@day26/shared'
import PixelFriend from './PixelFriend.vue'
import Receipt from './Receipt.vue'
import type { Mood } from './sprite'
import { currentStreak, loadDay, loadStats, recordResult, saveDay, type DayState } from './storage'

// In dev, ?date=2027-01-15 plays another day's dinner.
const devDate = import.meta.env.DEV ? new URLSearchParams(location.search).get('date') : null
const date = devDate && /^\d{4}-\d{2}-\d{2}$/.test(devDate) ? devDate : londonDate()
const dinner = generateDinner(date)
const { city, friends, solution } = dinner
const money = (x: number) => formatMoney(x, city.money)
const home = import.meta.env.BASE_URL

const saved = loadDay(date)
const state = reactive<DayState>(saved && saved.draft?.length === friends.length ? saved : { draft: friends.map(() => '') })
watch(() => state.draft, () => saveDay(date, state), { deep: true })
const stats = ref(loadStats())
const streak = computed(() => currentStreak(stats.value, date))

const screen = computed(() => (state.guess ? 'done' : state.startedAt ? 'play' : 'rules'))

const now = ref(Date.now())
let tick: number | undefined
onMounted(() => (tick = window.setInterval(() => (now.value = Date.now()), 1000)))
onBeforeUnmount(() => window.clearInterval(tick))
const seconds = computed(() =>
  state.startedAt ? Math.max(0, Math.floor(((state.finishedAt ?? now.value) - state.startedAt) / 1000)) : 0,
)
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const londonTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
const untilNext = computed(() => {
  const [h = 0, m = 0, s = 0] = londonTime.format(now.value).split(':').map(Number)
  const left = 86400 - (h * 3600 + m * 60 + s)
  return `${Math.floor(left / 3600)}:${String(Math.floor((left % 3600) / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`
})

const badgeOf = (i: number) => {
  const f = friends[i]!
  return f.coveredBy !== undefined ? { emoji: '🤷', name: 'Easy-going, covered' } : BADGES[f.badge]
}

function start() {
  state.startedAt = Date.now()
  saveDay(date, state)
  window.scrollTo({ top: 0 })
}

// Playing.
const parsed = computed(() => state.draft.map((t) => parseMoney(t, city.money)))
const stillToPay = computed(() => solution.total - parsed.value.reduce<number>((acc, a) => acc + (a ?? 0), 0))
const error = ref('')

function submit() {
  if (parsed.value.some((a) => a === null)) {
    error.value = 'Every friend needs an amount, even if it’s 0.'
    return
  }
  error.value = ''
  const guess = parsed.value as number[]
  state.guess = guess
  state.right = marks(dinner, guess).filter(Boolean).length
  state.finishedAt = Date.now()
  saveDay(date, state)
  stats.value = recordResult(date, state.right === friends.length)
  nextTick(() => window.scrollTo({ top: 0 }))
}

// The end.
const results = computed(() => (state.guess ? marks(dinner, state.guess) : null))
const moodOf = (i: number): Mood => {
  const r = results.value?.[i]
  return r === undefined ? 'neutral' : r ? 'happy' : 'sad'
}
const verdict = computed(() => {
  const right = state.right ?? 0
  if (right === friends.length) return 'Everyone’s happy. You absolute accountant.'
  if (right === 0) return 'Nobody’s happy. The group chat is going to be awkward.'
  if (right >= friends.length - 1) return 'So close. One friend is quietly fuming.'
  return 'Some happy faces, some sulking. Have a look at the working.'
})
const share = computed(() => (state.guess ? shareText(dinner, state.guess, seconds.value) : ''))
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
</script>

<template>
  <div class="af">
    <header class="top">
      <a class="back" :href="home">← Rusty mental maths</a>
      <h1>Anal<br />Friends</h1>
      <p class="sub">#{{ dinner.number }} · {{ londonDateLabel(date) }} · {{ city.flag }} {{ city.name }}</p>
      <div v-if="screen !== 'rules'" class="chips">
        <span>⏱ {{ clock(seconds) }}</span>
        <span v-if="screen === 'done'">{{ state.right }}/{{ friends.length }} happy</span>
        <span v-if="streak">🔥 {{ streak }} day streak</span>
      </div>
    </header>

    <!-- Screen 1: meet the friends and their rules. The clock hasn't started. -->
    <template v-if="screen === 'rules'">
      <section class="table" aria-label="The table">
        <div v-for="(f, i) in friends" :key="i" class="seat">
          <span class="sit">
            <PixelFriend class="sprite" :look="f.look" mood="happy" :party="f.badge === 'birthday'" />
            <span class="plank" aria-hidden="true"></span>
          </span>
          <span class="nm">{{ f.name }}</span>
        </div>
      </section>

      <section class="card">
        <h2>Dinner in {{ city.name }}</h2>
        <p>The bill's here. Work out what each friend owes. You get <strong>one go</strong>, and the clock starts when you press Start.</p>
        <ul>
          <li>Prices on the receipt are what you pay. No tax, tip or service to add.</li>
          <li>Friends with a rule pay first.</li>
          <li>Food for the table is shared by everyone at the table, birthday included.</li>
          <li>The 🤷 easy-going lot split whatever's left evenly.</li>
        </ul>
      </section>

      <section class="card">
        <h2>Who's at the table</h2>
        <div v-for="(f, i) in friends" :key="i" class="who">
          <PixelFriend class="mini" :look="f.look" mood="neutral" :party="f.badge === 'birthday'" />
          <div>
            <p class="who-name">{{ f.name }} <span class="tag">{{ badgeOf(i).emoji }} {{ badgeOf(i).name }}</span></p>
            <p class="rule">{{ ruleFor(dinner, i) }}</p>
            <p class="reason">{{ f.reason }}</p>
          </div>
        </div>
      </section>

      <button class="go" type="button" @click="start">Start the clock</button>
    </template>

    <!-- Screen 2: the receipt and a box for every friend. -->
    <div v-else-if="screen === 'play'" class="cols">
      <div class="left">
        <Receipt :dinner="dinner" />
      </div>
      <form class="card pay" @submit.prevent="submit">
        <h2>Who owes what?</h2>
        <div v-for="(f, i) in friends" :key="i" class="row">
          <PixelFriend class="mini" :look="f.look" mood="neutral" :party="f.badge === 'birthday'" />
          <div class="row-body">
            <label :for="`f${i}`" class="who-name">{{ f.name }} <span class="tag">{{ badgeOf(i).emoji }} {{ badgeOf(i).name }}</span></label>
            <p class="rule">{{ ruleFor(dinner, i) }}</p>
            <div class="field">
              <span class="cur">{{ city.money.symbol }}</span>
              <input :id="`f${i}`" v-model="state.draft[i]" inputmode="decimal" autocomplete="off" placeholder="0.00" />
            </div>
          </div>
        </div>
        <p class="owing" :class="{ ok: stillToPay === 0, over: stillToPay < 0 }">
          <template v-if="stillToPay > 0">Still to pay: {{ money(stillToPay) }}</template>
          <template v-else-if="stillToPay < 0">Over by {{ money(-stillToPay) }}</template>
          <template v-else>Adds up to the bill ✓</template>
          <small> of {{ money(solution.total) }}</small>
        </p>
        <p v-if="error" class="err" role="alert">{{ error }}</p>
        <button class="go" type="submit">Settle up</button>
        <p class="hint">One go only, so check your sums.</p>
      </form>
    </div>

    <!-- Screen 3: who's happy, and the working. -->
    <template v-else>
      <section class="table" aria-label="The table">
        <div v-for="(f, i) in friends" :key="i" class="seat" :class="moodOf(i)">
          <span class="sit">
            <PixelFriend class="sprite" :look="f.look" :mood="moodOf(i)" :party="f.badge === 'birthday'" />
            <span class="plank" aria-hidden="true"></span>
          </span>
          <span class="nm">{{ f.name }}</span>
        </div>
      </section>

      <div class="cols">
        <div class="left">
          <section class="card result">
            <h2>{{ state.right }} out of {{ friends.length }} friends happy</h2>
            <p>{{ verdict }}</p>
            <div v-for="(f, i) in friends" :key="i" class="res-row" :class="moodOf(i)">
              <span class="res-name">{{ results?.[i] ? '😊' : '😢' }} {{ f.name }}</span>
              <span class="res-you">You said {{ money(state.guess?.[i] ?? 0) }}</span>
              <span v-if="!results?.[i]" class="res-right">Right answer {{ money(solution.amounts[i] ?? 0) }}</span>
            </div>
            <textarea id="share-text" class="share" readonly :value="share" aria-label="Share text"></textarea>
            <button class="go" type="button" @click="copy">Copy result</button>
            <p class="copied" aria-live="polite">{{ copied }}</p>
            <dl class="stats">
              <div><dt>Played</dt><dd>{{ stats.played }}</dd></div>
              <div><dt>All happy</dt><dd>{{ stats.perfect }}</dd></div>
              <div><dt>Streak</dt><dd>{{ streak }}</dd></div>
              <div><dt>Best</dt><dd>{{ stats.best }}</dd></div>
            </dl>
            <p class="next">Next dinner in {{ untilNext }} (midnight UK time).</p>
          </section>
        </div>
        <div class="right">
          <section class="workings" aria-label="The working">
            <h2>The working</h2>
            <div v-for="(s, i) in solution.steps" :key="i" class="step">
              <h3>{{ s.title }}</h3>
              <p v-for="(l, j) in s.lines" :key="j">{{ l }}</p>
              <p v-if="s.result" class="res">{{ s.result }}</p>
            </div>
          </section>
          <Receipt :dinner="dinner" />
        </div>
      </div>
    </template>
  </div>
</template>

<style>
:root {
  color-scheme: dark;
  --wall: #4a1a1f;
  --wall-2: #3c1418;
  --panel: #5e2229;
  --ink: #fdf1dc;
  --muted: #e8cdb8;
  --mustard: #ffc845;
  --mustard-ink: #2a1408;
  --line: #1a1210;
  --wood: #9a6234;
  --wood-dark: #6f4122;
  --wood-light: #c58a52;
  --paper: #fdfdfb;
  --print: #4d4d52;
  --happy: #6bd47c;
  --sad: #6db5ff;
}
html,
body {
  margin: 0;
}
body {
  background:
    repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.025) 0 22px, transparent 22px 44px),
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
  max-width: 1080px;
  margin: 0 auto;
  padding: 12px max(16px, env(safe-area-inset-right)) 48px max(16px, env(safe-area-inset-left));
}
h1,
h2,
.go,
.chips {
  font-family: 'Press Start 2P', ui-monospace, monospace;
}
h1 {
  font-size: clamp(26px, 7vw, 40px);
  line-height: 1.15;
  margin: 8px 0 10px;
  color: var(--mustard);
  text-shadow: 3px 3px 0 var(--line);
}
h2 {
  font-size: 13px;
  line-height: 1.5;
  margin: 0 0 10px;
  color: var(--mustard);
}
h3 {
  font-size: 21px;
  font-weight: normal;
  margin: 12px 0 2px;
}
p {
  margin: 0 0 8px;
}
.back {
  color: var(--muted);
  text-decoration: none;
}
.sub {
  margin: 0 0 10px;
  color: var(--muted);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 10px;
}
.chips span {
  background: var(--wall-2);
  border: 2px solid var(--line);
  padding: 7px 8px;
}

/* The table: friends sit behind one long plank. */
.table {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin: 18px -4px 0;
  row-gap: 6px;
}
@media (min-width: 600px) {
  .table {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
}
.seat {
  display: grid;
  justify-items: center;
  text-align: center;
}
.sit {
  position: relative;
  display: block;
  width: 100%;
  height: 86px;
}
.sprite {
  position: absolute;
  left: 50%;
  bottom: 18px;
  width: 64px;
  height: 71px;
  transform: translateX(-50%);
}
.seat.happy .sprite,
.seat.sad .sprite {
  animation: bob 0.45s steps(3) 1;
}
.plank {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 26px;
  background:
    linear-gradient(var(--wood-light) 0 4px, transparent 4px),
    repeating-linear-gradient(90deg, transparent 0 34px, var(--wood-dark) 34px 36px),
    var(--wood);
  border-bottom: 4px solid var(--wood-dark);
}
.nm {
  margin-top: 4px;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.seat.happy .nm {
  color: var(--happy);
}
.seat.sad .nm {
  color: var(--sad);
}
@keyframes bob {
  0% {
    transform: translate(-50%, 0);
  }
  50% {
    transform: translate(-50%, -8px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .seat .sprite {
    animation: none !important;
  }
}

.cols {
  display: grid;
  gap: 0 28px;
  margin-top: 6px;
}
@media (min-width: 900px) {
  .cols {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    align-items: start;
  }
}

.card {
  background: var(--panel);
  border: 3px solid var(--line);
  box-shadow: 4px 4px 0 var(--line);
  padding: 14px;
  margin: 16px 0;
}
.card ul {
  margin: 0;
  padding-left: 20px;
}
.card li {
  margin: 4px 0;
}

/* A friend with their rule, on the rules screen and beside each box. */
.who,
.row {
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr);
  gap: 10px;
  padding: 12px 0;
  border-top: 2px dashed rgba(0, 0, 0, 0.35);
}
.who:first-of-type,
.row:first-of-type {
  border-top: 0;
  padding-top: 0;
}
.mini {
  width: 48px;
  height: 53px;
}
.who-name {
  display: block;
  font-size: 24px;
  margin: 0;
}
.tag {
  font-size: 19px;
  color: var(--mustard);
  white-space: nowrap;
}
.rule {
  margin: 2px 0 6px;
}
.reason {
  color: var(--muted);
  font-size: 19px;
  margin: 0;
}

/* Paying. */
.field {
  display: flex;
  align-items: center;
  background: var(--paper);
  border: 3px solid var(--line);
  color: #222;
}
.field:focus-within {
  outline: 3px solid var(--mustard);
}
.cur {
  font-family: 'IBM Plex Mono', ui-monospace, monospace;
  font-size: 22px;
  padding-left: 10px;
}
.field input {
  flex: 1;
  width: 100%;
  border: 0;
  background: transparent;
  font-family: 'IBM Plex Mono', ui-monospace, monospace;
  font-size: 24px;
  padding: 10px 8px;
  min-height: 52px;
  color: #1e1e22;
  outline: none;
}
.owing {
  font-size: 24px;
  margin: 12px 0 6px;
  color: var(--mustard);
}
.owing.ok {
  color: var(--happy);
}
.owing.over {
  color: #ff8a7e;
}
.owing small {
  font-size: 19px;
  color: var(--muted);
}
.err {
  color: #ff8a7e;
}
.hint {
  text-align: center;
  color: var(--muted);
  margin: 10px 0 0;
}
.go {
  display: block;
  width: 100%;
  min-height: 56px;
  margin-top: 10px;
  border: 3px solid var(--line);
  background: var(--mustard);
  color: var(--mustard-ink);
  font-size: 13px;
  box-shadow: 4px 4px 0 var(--line);
  cursor: pointer;
}
.go:active {
  transform: translate(3px, 3px);
  box-shadow: 1px 1px 0 var(--line);
}
.go:focus-visible {
  outline: 3px solid var(--ink);
  outline-offset: 2px;
}

/* The end. */
.res-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0 12px;
  padding: 6px 0;
  border-top: 2px dashed rgba(0, 0, 0, 0.35);
}
.res-name {
  font-size: 23px;
}
.res-you {
  text-align: right;
  white-space: nowrap;
}
.res-right {
  grid-column: 1 / -1;
  color: var(--sad);
}
.res-row.happy .res-you {
  color: var(--happy);
}
.share {
  display: block;
  width: 100%;
  margin-top: 14px;
  resize: none;
  background: var(--wall-2);
  color: var(--ink);
  border: 2px solid var(--line);
  font-family: ui-monospace, monospace;
  font-size: 16px;
  line-height: 1.5;
  padding: 10px;
  field-sizing: content;
  min-height: 4.5em;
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
  color: var(--mustard);
}
.next {
  color: var(--muted);
}
.workings {
  background: var(--paper);
  color: var(--print);
  font-family: 'IBM Plex Mono', ui-monospace, monospace;
  font-size: 14px;
  line-height: 1.5;
  padding: 18px;
  margin: 16px 0;
  box-shadow: 0 6px 0 rgba(0, 0, 0, 0.35);
}
.workings h2 {
  color: #2f2f33;
  font-size: 12px;
}
.workings h3 {
  font-size: 14px;
  font-weight: 600;
  color: #2f2f33;
  margin: 14px 0 2px;
}
.workings p {
  margin: 0;
  overflow-wrap: anywhere;
}
.workings .res {
  font-weight: 600;
  color: #1f1f22;
}
</style>
