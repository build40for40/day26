<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  BADGES,
  FACES,
  MAX_GUESSES,
  formatMoney,
  generateDinner,
  lineTotal,
  londonDate,
  londonDateLabel,
  parseMoney,
  reactions,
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
const groups = solution.groups
const money = (x: number) => formatMoney(x, city.money)
const home = import.meta.env.BASE_URL

const fresh = (): DayState => ({ startedAt: Date.now(), guesses: [], draft: groups.map(() => ''), done: false, won: false })
const saved = loadDay(date)
const state = reactive<DayState>(saved && saved.draft?.length === groups.length ? saved : fresh())
saveDay(date, state)
watch(() => state.draft, () => saveDay(date, state), { deep: true })
const stats = ref(loadStats())
const streak = computed(() => currentStreak(stats.value, date))

const now = ref(Date.now())
let tick: number | undefined
onMounted(() => (tick = window.setInterval(() => (now.value = Date.now()), 1000)))
onBeforeUnmount(() => window.clearInterval(tick))
const seconds = computed(() => Math.max(0, Math.floor(((state.finishedAt ?? now.value) - state.startedAt) / 1000)))
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const londonTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
const untilNext = computed(() => {
  const [h = 0, m = 0, s = 0] = londonTime.format(now.value).split(':').map(Number)
  const left = 86400 - (h * 3600 + m * 60 + s)
  return `${Math.floor(left / 3600)}:${String(Math.floor((left % 3600) / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`
})

// Guessing.
const last = computed(() => state.guesses.at(-1))
const faces = computed(() => (last.value ? reactions(dinner, last.value) : null))
const moodOf = (i: number): Mood => {
  const f = faces.value?.[i]
  return f === undefined ? 'neutral' : f === 0 ? 'happy' : f > 0 ? 'mad' : 'sad'
}
const moodWords: Record<Mood, string> = { neutral: '', happy: 'spot on', mad: 'too much', sad: 'too little' }
const locked = computed(() => groups.map((g, gi) => state.guesses.some((gs) => gs[gi] === g.amount)))
const parsed = computed(() => state.draft.map((t) => parseMoney(t, city.money)))
const stillToPay = computed(
  () => solution.total - groups.reduce((acc, g, gi) => acc + (locked.value[gi] ? g.amount : (parsed.value[gi] ?? 0)) * g.members.length, 0),
)
const guessNo = computed(() => Math.min(state.guesses.length + (state.done ? 0 : 1), MAX_GUESSES))
const error = ref('')
const bump = ref(0)

const names = (list: number[]) => {
  const n = list.map((i) => friends[i]!.name)
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} & ${n.at(-1)}` : (n[0] ?? '')
}
const history = (gi: number) =>
  state.guesses.map((gs) => {
    const a = gs[gi] ?? 0
    return { amount: a, face: FACES[Math.sign(a - groups[gi]!.amount)] }
  })

function submit() {
  if (state.done) return
  const guess = groups.map((g, gi) => (locked.value[gi] ? g.amount : parsed.value[gi]))
  if (guess.some((x) => x === null || x === undefined)) {
    error.value = 'Every box needs a number, even a wild guess.'
    return
  }
  error.value = ''
  const g = guess as number[]
  state.guesses.push(g)
  groups.forEach((gr, gi) => {
    if (g[gi] === gr.amount) state.draft[gi] = formatMoney(gr.amount, city.money, false)
  })
  const won = g.every((a, gi) => a === groups[gi]!.amount)
  if (won || state.guesses.length >= MAX_GUESSES) {
    state.done = true
    state.won = won
    state.finishedAt = Date.now()
    stats.value = recordResult(date, won)
    nextTick(() => document.getElementById('result')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  saveDay(date, state)
  bump.value++
}

// Ending.
const share = computed(() => shareText(dinner, state.guesses, state.won, seconds.value))
const copied = ref('')
async function copy() {
  try {
    await navigator.clipboard.writeText(share.value)
    copied.value = 'Copied. Go and gloat.'
  } catch {
    const box = document.getElementById('share-text') as HTMLTextAreaElement | null
    box?.select()
    copied.value = 'Selected. Copy it from there.'
  }
}

// The friend sheet.
const open = ref<number | null>(null)
const openFriend = computed(() => (open.value === null ? null : friends[open.value]!))
const ordered = (i: number) => dinner.items.filter((it) => it.owner === i)
const badgeOf = (i: number) => {
  const f = friends[i]!
  return f.coveredBy !== undefined ? { emoji: '🤷', name: 'Easy-going, covered' } : BADGES[f.badge]
}
const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Escape') open.value = null
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="af">
    <header class="top">
      <a class="back" :href="home">← Rusty mental maths</a>
      <h1>Anal<br />Friends</h1>
      <p class="sub">#{{ dinner.number }} · {{ londonDateLabel(date) }} · {{ city.flag }} {{ city.name }}</p>
      <div class="chips">
        <span>⏱ {{ clock(seconds) }}</span>
        <span>Guess {{ guessNo }}/{{ MAX_GUESSES }}</span>
        <span v-if="streak">🔥 {{ streak }} day streak</span>
      </div>
    </header>

    <section class="table" :class="`n${friends.length}`" aria-label="The table">
      <button v-for="(f, i) in friends" :key="i" class="seat" :class="moodOf(i)" type="button" @click="open = i">
        <span class="sit">
          <PixelFriend :key="`${i}-${bump}`" class="sprite" :look="f.look" :mood="moodOf(i)" :party="f.badge === 'birthday'" />
          <span class="plank" aria-hidden="true"></span>
        </span>
        <span class="nm">{{ f.name }}</span>
        <span class="bd" :title="badgeOf(i).name">{{ badgeOf(i).emoji }}</span>
        <span class="rx">{{ faces ? `${FACES[faces[i] ?? 0]} ${moodWords[moodOf(i)]}` : '' }}</span>
      </button>
    </section>
    <p class="tap">Tap a friend to see how they pay.</p>

    <div class="cols">
      <div class="left">
        <details class="card" :open="!state.guesses.length">
          <summary>How to play</summary>
          <ul>
            <li>Work out what every friend owes. Tap a friend to read their rule.</li>
            <li>Friends who owe the same share a box, so you type one amount per box.</li>
            <li>{{ MAX_GUESSES }} guesses. 😊 spot on, 😠 you overcharged them, 😢 you undercharged them. Faces don't say by how much.</li>
            <li>Same dinner for everyone. A new one turns up at midnight UK time.</li>
          </ul>
        </details>
        <section class="card">
          <h2>How bills work in {{ city.name }}</h2>
          <ul>
            <li v-for="(line, i) in city.howBills(dinner.setup)" :key="i">{{ line }}</li>
          </ul>
          <p class="trick">💡 {{ city.shortcut(dinner.setup) }}</p>
          <h3>Who pays what</h3>
          <ul>
            <li>Anyone with a rule pays their bit first. Tap them to see it.</li>
            <li>Food for the table is split between everyone at the table, birthday included.</li>
            <li>Whatever's left is split evenly by the 🤷 easy-going lot, plus anyone whose rule says they join in.</li>
          </ul>
        </section>
        <Receipt :dinner="dinner" />
      </div>

      <div class="right">
        <form v-if="!state.done" class="card pay" @submit.prevent="submit">
          <h2>Who owes what?</h2>
          <div v-for="(g, gi) in groups" :key="gi" class="group" :class="{ locked: locked[gi] }">
            <div class="faces">
              <PixelFriend v-for="i in g.members" :key="i" :look="friends[i]!.look" :mood="moodOf(i)" :party="false" />
            </div>
            <label :for="`g${gi}`">
              {{ names(g.members) }}<span v-if="g.members.length > 1"> pay</span><span v-else> pays</span>
              <span v-if="g.members.length > 1" class="each"> each</span>
            </label>
            <div class="field">
              <span class="cur">{{ city.money.symbol }}</span>
              <input
                :id="`g${gi}`"
                v-model="state.draft[gi]"
                inputmode="decimal"
                autocomplete="off"
                placeholder="0.00"
                :disabled="locked[gi]"
                :aria-label="`What ${names(g.members)} owe`"
              />
              <span v-if="locked[gi]" class="tick">✓</span>
            </div>
            <ol v-if="state.guesses.length" class="hist">
              <li v-for="(h, k) in history(gi)" :key="k">{{ h.face }} {{ money(h.amount) }}</li>
            </ol>
          </div>
          <p v-if="solution.zeroes.length" class="zero">
            <span v-for="i in solution.zeroes" :key="i">{{ badgeOf(i).emoji }} {{ friends[i]!.name }} pays nothing tonight. </span>
          </p>
          <p class="owing" :class="{ ok: stillToPay === 0, over: stillToPay < 0 }">
            <template v-if="stillToPay > 0">Still to pay: {{ money(stillToPay) }}</template>
            <template v-else-if="stillToPay < 0">Over by {{ money(-stillToPay) }}</template>
            <template v-else>Adds up to the bill ✓</template>
            <small> of {{ money(solution.total) }}</small>
          </p>
          <p v-if="error" class="err" role="alert">{{ error }}</p>
          <button class="go" type="submit">Settle up ({{ guessNo }}/{{ MAX_GUESSES }})</button>
        </form>

        <section v-else id="result" class="card result">
          <h2>{{ state.won ? 'Bill settled!' : 'Security has been called' }}</h2>
          <p v-if="state.won">
            {{ state.guesses.length === 1 ? 'First go. Show off.' : `Done in ${state.guesses.length} guesses and ${clock(seconds)}.` }} Everyone's still friends.
          </p>
          <p v-else>Five goes and the table's still arguing. The working's below, no judgement.</p>
          <textarea id="share-text" class="share" readonly :value="share" :rows="share.split('\n').length" aria-label="Share text"></textarea>
          <button class="go" type="button" @click="copy">Copy result</button>
          <p class="copied" aria-live="polite">{{ copied }}</p>
          <dl class="stats">
            <div><dt>Played</dt><dd>{{ stats.played }}</dd></div>
            <div><dt>Won</dt><dd>{{ stats.played ? Math.round((stats.wins / stats.played) * 100) : 0 }}%</dd></div>
            <div><dt>Streak</dt><dd>{{ streak }}</dd></div>
            <div><dt>Best</dt><dd>{{ stats.best }}</dd></div>
          </dl>
          <p class="next">Next dinner in {{ untilNext }} (midnight UK time).</p>
        </section>

        <section v-if="state.done" class="workings" aria-label="The working">
          <h2>The working</h2>
          <div v-for="(s, i) in solution.steps" :key="i" class="step">
            <h3>{{ s.title }}</h3>
            <p v-for="(l, j) in s.lines" :key="j">{{ l }}</p>
            <p v-if="s.result" class="res">{{ s.result }}</p>
          </div>
        </section>
      </div>
    </div>

    <div v-if="openFriend && open !== null" class="sheet" role="dialog" aria-modal="true" :aria-label="openFriend.name" @click.self="open = null">
      <div class="sheet-card">
        <button class="x" type="button" aria-label="Close" @click="open = null">×</button>
        <div class="sheet-head">
          <PixelFriend class="big" :look="openFriend.look" :mood="moodOf(open)" :party="openFriend.badge === 'birthday'" />
          <div>
            <h2>{{ openFriend.name }}</h2>
            <p class="badge">{{ badgeOf(open).emoji }} {{ badgeOf(open).name }}</p>
            <p v-if="openFriend.veg" class="diet">🌱 Veggie (only changes what they ordered)</p>
          </div>
        </div>
        <h3>The rule</h3>
        <p>{{ ruleFor(dinner, open) }}</p>
        <h3>Why</h3>
        <p>{{ openFriend.reason }}</p>
        <h3>Ordered</h3>
        <ul class="ordered">
          <li v-for="(it, k) in ordered(open)" :key="k">
            <span>{{ it.qty > 1 ? `${it.qty} × ` : '' }}{{ it.name }}</span>
            <span>{{ it.price ? money(lineTotal(it)) : 'free' }}</span>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<style>
:root {
  color-scheme: dark;
  --wall: #4a1a1f;
  --wall-2: #3c1418;
  --panel: #5e2229;
  --panel-2: #6e2a32;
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
  --mad: #ff6b5e;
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
  color: var(--mustard);
  margin: 12px 0 2px;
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
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 18px -4px 0;
  row-gap: 6px;
}
.seat {
  all: unset;
  cursor: pointer;
  display: grid;
  justify-items: center;
  text-align: center;
  padding: 0 0 4px;
  border-radius: 2px;
}
.seat:focus-visible {
  outline: 3px solid var(--mustard);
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
  font-size: 21px;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bd {
  font-size: 18px;
  line-height: 22px;
  height: 22px;
  overflow: hidden;
}
.rx {
  font-size: 17px;
  line-height: 21px;
  min-height: 21px;
  white-space: nowrap;
  color: var(--muted);
}
.seat.happy .rx {
  color: var(--happy);
}
.seat.mad .rx {
  color: var(--mad);
}
.seat.sad .rx {
  color: var(--sad);
}
.tap {
  text-align: center;
  color: var(--muted);
  margin: 6px 0 0;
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
  .sprite {
    animation: none;
  }
}

.cols {
  display: grid;
  gap: 0 28px;
  margin-top: 10px;
}
@media (min-width: 900px) {
  .table.n5,
  .table.n6,
  .table.n7,
  .table.n8 {
    grid-template-columns: repeat(8, minmax(0, 1fr));
  }
  .cols {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    align-items: start;
  }
  .right {
    position: sticky;
    top: 12px;
    max-height: calc(100vh - 24px);
    overflow-y: auto;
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
summary {
  cursor: pointer;
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 13px;
  color: var(--mustard);
}
details[open] summary {
  margin-bottom: 8px;
}
.trick {
  background: var(--wall-2);
  border-left: 4px solid var(--mustard);
  padding: 8px 10px;
  margin: 12px 0 0;
}

/* Paying. */
.group {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 4px 10px;
  align-items: center;
  padding: 10px 0;
  border-top: 2px dashed rgba(0, 0, 0, 0.35);
}
.group:first-of-type {
  border-top: 0;
}
.faces {
  grid-row: span 2;
  display: flex;
  flex-wrap: wrap;
  width: 76px;
  gap: 2px;
}
.faces svg {
  width: 36px;
  height: 40px;
}
.each {
  color: var(--muted);
}
.field {
  display: flex;
  align-items: center;
  background: var(--paper);
  border: 3px solid var(--line);
  color: #222;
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
.field:focus-within {
  outline: 3px solid var(--mustard);
}
.locked .field {
  background: #d9f5de;
}
.tick {
  color: #2b8a3e;
  font-size: 24px;
  padding-right: 10px;
}
.hist {
  grid-column: 2;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  list-style: none;
  margin: 2px 0 0;
  padding: 0;
  font-size: 19px;
  color: var(--muted);
}
.zero {
  color: var(--muted);
  margin: 6px 0;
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
  color: var(--mad);
}
.owing small {
  font-size: 19px;
  color: var(--muted);
}
.err {
  color: var(--mad);
  margin: 4px 0;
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
.result p {
  margin: 0 0 10px;
}
.share {
  display: block;
  width: 100%;
  resize: none;
  background: var(--wall-2);
  color: var(--ink);
  border: 2px solid var(--line);
  font-family: ui-monospace, monospace;
  font-size: 16px;
  line-height: 1.5;
  padding: 10px;
  field-sizing: content;
  min-height: 7.5em;
}
.copied {
  min-height: 1em;
  color: var(--happy);
  margin: 6px 0 0 !important;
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

/* The friend sheet. */
.sheet {
  position: fixed;
  inset: 0;
  background: rgba(20, 8, 9, 0.72);
  display: grid;
  align-items: end;
  justify-items: center;
  z-index: 10;
}
.sheet-card {
  position: relative;
  width: min(520px, 100%);
  max-height: 88vh;
  overflow-y: auto;
  background: var(--panel);
  border: 3px solid var(--line);
  border-bottom: 0;
  padding: 18px 18px calc(22px + env(safe-area-inset-bottom));
}
@media (min-width: 600px) {
  .sheet {
    align-items: center;
  }
  .sheet-card {
    border-bottom: 3px solid var(--line);
    box-shadow: 6px 6px 0 var(--line);
  }
}
.sheet-card p {
  margin: 0;
}
.sheet-head {
  display: flex;
  gap: 14px;
  align-items: center;
}
.big {
  width: 90px;
  height: 100px;
  flex: none;
}
.badge {
  font-size: 23px;
}
.diet {
  color: var(--muted);
}
.x {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 44px;
  height: 44px;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-size: 32px;
  cursor: pointer;
}
.ordered {
  list-style: none;
  padding: 0;
  margin: 0;
}
.ordered li {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
</style>
