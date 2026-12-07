<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  buildAnalFriends,
  expandGroupGuess,
  FACE_EMOJI,
  facesForGuess,
  formatDuration,
  formatMoney,
  londonDate,
  londonDateLabel,
  MAX_GUESSES,
  parseMoney,
  PERSONALITIES,
  plainRule,
  previousLondonDate,
  shareText,
  stillToPay,
  type Face,
  type Friend,
} from '@day26/shared'
import PixelFriend from './PixelFriend.vue'
import { clearDay, loadDay, loadMeta, saveDay, saveMeta, type DaySave } from './storage'

const home = import.meta.env.BASE_URL
const date = londonDate()
const dateLabel = londonDateLabel(date)
const dinner = buildAnalFriends(date)
const money = (cents: number) => formatMoney(dinner.city.currency, cents)

const earlier = loadDay(date)
const meta = loadMeta()
const streakNow =
  meta.lastWinDate === date || meta.lastWinDate === previousLondonDate(date) ? meta.streak : 0

const stage = ref<DaySave['stage']>(earlier?.stage ?? 'intro')
const inputs = ref<string[]>(earlier?.inputs ?? dinner.groups.map(() => ''))
const guesses = ref(earlier?.guesses ?? [])
const startedAt = ref<number | null>(earlier?.startedAt ?? null)
const finishedAt = ref<number | null>(earlier?.finishedAt ?? null)
const won = ref(earlier?.won ?? false)
const streak = ref(streakNow)
const selected = ref<number | null>(null)
const copied = ref(false)
const copyFailed = ref(false)
const now = ref(Date.now())

let tick = 0
if (stage.value === 'play') tick = window.setInterval(() => (now.value = Date.now()), 1000)
onBeforeUnmount(() => window.clearInterval(tick))

const selectedFriend = computed(() => (selected.value === null ? null : dinner.friends[selected.value] ?? null))

const latestFaces = computed<Array<Face | 'idle'>>(() => {
  const last = guesses.value[guesses.value.length - 1]
  if (!last) return dinner.friends.map(() => 'idle' as const)
  return last.faces
})

const parsedGroups = computed(() => inputs.value.map((value) => parseMoney(value)))
const remaining = computed(() => stillToPay(dinner, parsedGroups.value))
const canGuess = computed(
  () =>
    stage.value === 'play' &&
    guesses.value.length < MAX_GUESSES &&
    parsedGroups.value.every((cents) => cents !== null),
)

const elapsed = computed(() => {
  const start = startedAt.value
  if (!start) return 0
  const end = finishedAt.value ?? now.value
  return end - start
})

const share = computed(() =>
  shareText(dinner, guesses.value.map((g) => g.faces), elapsed.value, won.value),
)

watch(
  [stage, inputs, guesses, startedAt, finishedAt, won],
  () => {
    saveDay(date, {
      stage: stage.value,
      inputs: inputs.value,
      guesses: guesses.value,
      startedAt: startedAt.value,
      finishedAt: finishedAt.value,
      won: won.value,
    })
  },
  { deep: true },
)

function ownerLabel(owner: number): string {
  if (owner < 0) return 'table'
  return dinner.friends[owner]?.name ?? ''
}

function openReceipt() {
  if (!startedAt.value) startedAt.value = Date.now()
  now.value = Date.now()
  stage.value = 'play'
  window.clearInterval(tick)
  tick = window.setInterval(() => (now.value = Date.now()), 1000)
}

function finish(didWin: boolean) {
  won.value = didWin
  finishedAt.value = Date.now()
  window.clearInterval(tick)
  stage.value = 'done'
  if (didWin) {
    const next = meta.lastWinDate === previousLondonDate(date) ? meta.streak + 1 : 1
    streak.value = next
    saveMeta({ streak: next, lastWinDate: date })
  } else {
    streak.value = 0
    saveMeta({ streak: 0, lastWinDate: meta.lastWinDate })
  }
}

function submitGuess() {
  if (!canGuess.value) return
  const groupCents = parsedGroups.value.map((cents) => cents ?? 0)
  const perFriend = expandGroupGuess(dinner.groups, groupCents)
  const faces = facesForGuess(perFriend, dinner.sharesCents)
  guesses.value = [...guesses.value, { groupCents, faces }]
  if (faces.every((face) => face === 'happy')) finish(true)
  else if (guesses.value.length >= MAX_GUESSES) finish(false)
}

function tapFriend(index: number) {
  selected.value = selected.value === index ? null : index
}

const RESET_TAPS = 5
let taps: number[] = []
function tapTitle() {
  const t = Date.now()
  taps = [...taps.filter((x) => t - x < 2000), t]
  if (taps.length >= RESET_TAPS) {
    taps = []
    window.clearInterval(tick)
    clearDay(date)
    stage.value = 'intro'
    inputs.value = dinner.groups.map(() => '')
    guesses.value = []
    startedAt.value = null
    finishedAt.value = null
    won.value = false
    selected.value = null
    copied.value = false
    streak.value = streakNow
  }
}

async function copyResult() {
  copyFailed.value = false
  try {
    await navigator.clipboard.writeText(share.value)
    copied.value = true
  } catch {
    copyFailed.value = true
  }
}

function remainingCopy(): string {
  const left = remaining.value
  if (left === null) return 'Fill every box to see if it adds up.'
  if (left === 0) return 'That adds up to the total.'
  if (left > 0) return `Still to pay: ${money(left)}`
  return `That's ${money(-left)} too much.`
}

function groupLabel(size: number): string {
  return size === 1 ? 'They pay' : 'Each of them pays'
}

function personalityOf(friend: Friend) {
  return PERSONALITIES[friend.personality]
}
</script>

<template>
  <div class="booth">
    <header class="top">
      <a class="back" :href="home">All games</a>
      <p class="kicker">Daily bill split</p>
      <h1 @click="tapTitle">Anal Friends</h1>
      <p class="meta">
        #{{ dinner.puzzleNumber }} · {{ dinner.city.flag }} {{ dinner.city.name }} · {{ dateLabel }}
      </p>
    </header>

    <section v-if="stage === 'intro'" class="intro">
      <div class="party intro-party">
        <div v-for="friend in dinner.friends" :key="friend.name" class="seat">
          <PixelFriend :palette="friend.palette" />
          <span class="seat-name">{{ friend.name }} {{ personalityOf(friend).badge }}</span>
        </div>
      </div>
      <div class="pixel-table" aria-hidden="true"></div>
      <p class="blurb">
        Tonight at {{ dinner.restaurant }}. {{ dinner.friends.length }} friends, one receipt, and
        nobody brought a calculator.
      </p>
      <p v-if="streak" class="streak">Streak {{ streak }}</p>
      <article class="rules">
        <h2>How bills work here</h2>
        <p v-for="line in dinner.howBillsWork" :key="line">{{ line }}</p>
      </article>
      <button type="button" class="pixel-btn" @click="openReceipt">Open the receipt</button>
    </section>

    <template v-else>
      <p class="hint">Tap a friend to read their rule. {{ guesses.length }}/{{ MAX_GUESSES }} guesses.</p>
      <div class="party">
        <button
          v-for="(friend, i) in dinner.friends"
          :key="friend.name"
          type="button"
          class="seat"
          :class="{ picked: selected === i }"
          :aria-label="`${friend.name}, ${personalityOf(friend).label}`"
          @click="tapFriend(i)"
        >
          <span class="sprite-wrap">
            <PixelFriend :palette="friend.palette" :face="latestFaces[i]" />
            <span class="badge-corner">{{ personalityOf(friend).badge }}</span>
            <span v-if="latestFaces[i] !== 'idle'" class="react">{{ FACE_EMOJI[latestFaces[i]!] }}</span>
          </span>
          <span class="seat-name">{{ friend.name }}</span>
        </button>
      </div>
      <div class="pixel-table" aria-hidden="true"></div>

      <aside v-if="selectedFriend" class="friend-card">
        <p class="friend-card-title">
          {{ personalityOf(selectedFriend).badge }}
          {{ selectedFriend.name }}
          ·
          {{ personalityOf(selectedFriend).label }}
        </p>
        <p>{{ selectedFriend.reason }}</p>
        <p>{{ plainRule(selectedFriend, dinner.friends) }}</p>
      </aside>

      <article class="receipt" aria-label="Restaurant receipt">
        <div class="serrated top"></div>
        <div class="receipt-body">
          <p class="center brand">{{ dinner.restaurant }}</p>
          <p class="center faded">{{ dinner.city.name }} · {{ dateLabel }}</p>
          <p class="center faded">Table 4 · {{ dinner.friends.length }} covers</p>
          <p class="rule">--------------------------------</p>
          <div v-for="(item, i) in dinner.items" :key="i" class="line">
            <span class="dish">{{ item.name }}</span>
            <span class="dots"></span>
            <span class="who">{{ ownerLabel(item.owner) }}</span>
            <span class="amt">{{ money(item.priceCents) }}</span>
          </div>
          <p class="rule">--------------------------------</p>
          <div class="line">
            <span>Subtotal</span>
            <span class="dots"></span>
            <span class="amt">{{ money(dinner.subtotalCents) }}</span>
          </div>
          <div v-if="dinner.taxCents" class="line faded">
            <span>NYC tax 8.875%</span>
            <span class="dots"></span>
            <span class="amt">{{ money(dinner.taxCents) }}</span>
          </div>
          <div v-if="dinner.tipCents" class="line faded">
            <span>Tip {{ dinner.tipMilliPercent / 1000 }}% pre-tax</span>
            <span class="dots"></span>
            <span class="amt">{{ money(dinner.tipCents) }}</span>
          </div>
          <div v-if="dinner.serviceCents" class="line faded">
            <span>Service 12.5%</span>
            <span class="dots"></span>
            <span class="amt">{{ money(dinner.serviceCents) }}</span>
          </div>
          <div v-if="dinner.copertoTotalCents" class="line faded">
            <span>Coperto {{ dinner.friends.length }} × {{ money(dinner.copertoCents) }}</span>
            <span class="dots"></span>
            <span class="amt">{{ money(dinner.copertoTotalCents) }}</span>
          </div>
          <div class="line total">
            <span>Total</span>
            <span class="dots"></span>
            <span class="amt">{{ money(dinner.totalCents) }}</span>
          </div>
          <p class="rule">--------------------------------</p>
          <p class="center faded tiny">How bills work here</p>
          <p v-for="line in dinner.howBillsWork" :key="line" class="faded tiny">{{ line }}</p>
          <p class="center thanks">Thank you. Please split it yourselves.</p>
        </div>
        <div class="serrated bottom"></div>
      </article>

      <section class="guesses">
        <article v-for="(group, gi) in dinner.groups" :key="gi" class="group">
          <div class="group-people">
            <button
              v-for="index in group.friendIndexes"
              :key="index"
              type="button"
              class="mini"
              @click="tapFriend(index)"
            >
              <PixelFriend :palette="dinner.friends[index]!.palette" :face="latestFaces[index]" :size="36" />
              <span>{{ dinner.friends[index]!.name }} {{ personalityOf(dinner.friends[index]!).badge }}</span>
            </button>
          </div>
          <label class="pay-label">
            {{ groupLabel(group.friendIndexes.length) }}
            <span v-if="stage === 'done'" class="answer">{{ money(group.cents) }}</span>
            <input
              v-else
              :value="inputs[gi]"
              inputmode="decimal"
              enterkeyhint="done"
              autocomplete="off"
              placeholder="0.00"
              :aria-label="groupLabel(group.friendIndexes.length)"
              @input="inputs[gi] = ($event.target as HTMLInputElement).value"
            >
          </label>
        </article>

        <p class="live" :class="{ ok: remaining === 0, over: remaining !== null && remaining < 0 }">
          {{ remainingCopy() }}
        </p>
        <p class="timer">{{ formatDuration(elapsed) }}</p>

        <button
          v-if="stage === 'play'"
          type="button"
          class="pixel-btn"
          :disabled="!canGuess"
          @click="submitGuess"
        >
          Guess ({{ guesses.length + 1 }}/{{ MAX_GUESSES }})
        </button>

        <div v-if="guesses.length" class="face-rows" aria-label="Guess history">
          <p v-for="(row, i) in guesses" :key="i" class="face-row">
            <span v-for="(face, fi) in row.faces" :key="fi">{{ FACE_EMOJI[face] }}</span>
          </p>
        </div>
      </section>

      <section v-if="stage === 'done'" class="result">
        <h2>{{ won ? 'You nailed it.' : 'The waiter is giving you a look.' }}</h2>
        <p>
          {{ won ? `Got it in ${guesses.length}/${MAX_GUESSES}.` : `Five guesses, no dice.` }}
          {{ formatDuration(elapsed) }}.
          <template v-if="won && streak"> Streak {{ streak }}.</template>
        </p>

        <article class="walkthrough">
          <h3>How it actually splits</h3>
          <div
            v-for="(line, i) in dinner.steps"
            :key="i"
            class="step"
            :class="line.tone"
            :style="{ paddingLeft: `${(line.indent ?? 0) * 0.75}rem` }"
          >
            <span>{{ line.text }}</span>
            <span v-if="line.amountCents !== undefined" class="step-amt">{{ money(line.amountCents) }}</span>
          </div>
        </article>

        <label class="share-label">
          Share (no spoilers)
          <textarea class="share" readonly :value="share" rows="4"></textarea>
        </label>
        <button type="button" class="pixel-btn" @click="copyResult">
          {{ copied ? 'Copied' : 'Copy result' }}
        </button>
        <p v-if="copyFailed" class="muted-copy">Copy failed. Select the text above instead.</p>
        <p class="muted-copy">Come back tomorrow for another dinner.</p>
      </section>
    </template>
  </div>
</template>

<style scoped>
:global(body) {
  background: #0c1612;
}

.booth {
  min-height: 100dvh;
  max-width: 28rem;
  margin: 0 auto;
  padding: 0.75rem 0.85rem 2.5rem;
  background:
    radial-gradient(ellipse at 50% -10%, #315544 0%, #14261f 52%, #0c1612 100%);
  color: #f3efe3;
  overflow-x: hidden;
}

.top {
  text-align: center;
}

.back {
  display: inline-block;
  color: #c8d5cc;
  font-size: 0.9rem;
}

.kicker {
  margin: 0.6rem 0 0.2rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  font-size: 0.7rem;
  color: #c3d2c8;
}

h1 {
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 0.95rem;
  line-height: 1.55;
  margin: 0.2rem 0;
  color: #f7f1e0;
}

h2,
h3 {
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 0.7rem;
  line-height: 1.6;
  margin: 0 0 0.6rem;
}

.meta,
.hint,
.blurb,
.streak,
.timer,
.muted-copy {
  color: #c3d2c8;
}

.hint,
.blurb {
  text-align: center;
}

.party {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.35rem 0.55rem;
  margin: 0.75rem 0 0.2rem;
}

.seat {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 4.4rem;
  padding: 0.2rem;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.seat.picked {
  outline: 2px solid #f1d48a;
  outline-offset: 2px;
}

.seat-name,
.mini span {
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 0.45rem;
  line-height: 1.5;
  text-align: center;
}

.seat-name {
  display: block;
}

.sprite-wrap {
  position: relative;
}

.badge-corner {
  position: absolute;
  left: -0.2rem;
  top: -0.15rem;
  font-size: 0.8rem;
  line-height: 1;
}

.react {
  position: absolute;
  right: -0.15rem;
  bottom: 0.15rem;
  font-size: 0.95rem;
  line-height: 1;
}

.pixel-table {
  height: 1.4rem;
  margin: 0.55rem 1.4rem 1rem;
  background:
    repeating-linear-gradient(90deg, #6b3f24 0 8px, #7a4a2a 8px 16px);
  box-shadow: 0 6px 0 #3a2114;
  clip-path: polygon(4% 0, 96% 0, 100% 100%, 0 100%);
}

.rules,
.friend-card,
.walkthrough,
.group {
  background: #1d332b;
  border: 2px solid #3d5c4d;
  padding: 0.85rem;
  margin: 0.75rem 0;
}

.rules p,
.friend-card p {
  margin: 0.35rem 0;
}

.pixel-btn {
  display: block;
  width: 100%;
  min-height: 3.2rem;
  margin: 0.75rem 0;
  padding: 0.8rem 0.6rem;
  border: 3px solid #f7f1e0;
  background: #c45c26;
  color: #f7f1e0;
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 0.62rem;
  line-height: 1.5;
  box-shadow: 4px 4px 0 #0c1612;
  cursor: pointer;
}

.pixel-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.receipt {
  margin: 1rem 0;
  filter: drop-shadow(0 10px 14px rgba(0, 0, 0, 0.35));
}

.receipt-body {
  background: #f3efe3;
  color: #5a564e;
  font-family: VT323, ui-monospace, monospace;
  font-size: 1.28rem;
  line-height: 1.2;
  padding: 0.35rem 0.85rem 0.7rem;
}

.serrated {
  height: 10px;
  background: #f3efe3;
}

.serrated.top {
  clip-path: polygon(
    0 100%,
    8px 0,
    16px 100%,
    24px 0,
    32px 100%,
    40px 0,
    48px 100%,
    56px 0,
    64px 100%,
    72px 0,
    80px 100%,
    88px 0,
    96px 100%,
    104px 0,
    112px 100%,
    120px 0,
    128px 100%,
    136px 0,
    144px 100%,
    152px 0,
    160px 100%,
    168px 0,
    176px 100%,
    184px 0,
    192px 100%,
    200px 0,
    208px 100%,
    216px 0,
    224px 100%,
    232px 0,
    240px 100%,
    248px 0,
    256px 100%,
    264px 0,
    272px 100%,
    280px 0,
    288px 100%,
    296px 0,
    304px 100%,
    312px 0,
    320px 100%,
    328px 0,
    336px 100%,
    344px 0,
    352px 100%,
    360px 0,
    368px 100%,
    376px 0,
    384px 100%,
    392px 0,
    400px 100%
  );
}

.serrated.bottom {
  clip-path: polygon(
    0 0,
    8px 100%,
    16px 0,
    24px 100%,
    32px 0,
    40px 100%,
    48px 0,
    56px 100%,
    64px 0,
    72px 100%,
    80px 0,
    88px 100%,
    96px 0,
    104px 100%,
    112px 0,
    120px 100%,
    128px 0,
    136px 100%,
    144px 0,
    152px 100%,
    160px 0,
    168px 100%,
    176px 0,
    184px 100%,
    192px 0,
    200px 100%,
    208px 0,
    216px 100%,
    224px 0,
    232px 100%,
    240px 0,
    248px 100%,
    256px 0,
    264px 100%,
    272px 0,
    280px 100%,
    288px 0,
    296px 100%,
    304px 0,
    312px 100%,
    320px 0,
    328px 100%,
    336px 0,
    344px 100%,
    352px 0,
    360px 100%,
    368px 0,
    376px 100%,
    384px 0,
    392px 100%,
    400px 0
  );
}

.center {
  text-align: center;
}

.brand {
  font-size: 1.55rem;
  color: #3f3c37;
  margin: 0.2rem 0;
}

.faded {
  color: #7d7870;
}

.tiny {
  font-size: 1.05rem;
  margin: 0.15rem 0;
}

.rule {
  margin: 0.2rem 0;
  letter-spacing: 0.04em;
  color: #8a857a;
}

.line {
  display: flex;
  align-items: baseline;
  gap: 0.35rem;
  min-width: 0;
}

.dish {
  max-width: 42%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.who {
  color: #8a857a;
  font-size: 1.05rem;
}

.dots {
  flex: 1;
  border-bottom: 1px dotted #c4bdae;
  min-width: 0.4rem;
  transform: translateY(-0.25em);
}

.amt {
  font-variant-numeric: tabular-nums;
}

.total {
  color: #2f2c28;
  font-size: 1.4rem;
}

.thanks {
  margin-top: 0.6rem;
  color: #6f6a62;
}

.group-people {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-bottom: 0.5rem;
}

.mini {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 4.2rem;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.pay-label {
  display: block;
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 0.5rem;
  line-height: 1.6;
}

.pay-label input {
  margin-top: 0.35rem;
  font-family: VT323, ui-monospace, monospace;
  font-size: 1.8rem;
  min-height: 3.2rem;
  background: #f3efe3;
  color: #3d3a35;
  border: 2px solid #c4bdae;
  border-radius: 0;
}

.answer {
  display: block;
  margin-top: 0.35rem;
  font-family: VT323, ui-monospace, monospace;
  font-size: 1.8rem;
  color: #f7f1e0;
}

.live {
  text-align: center;
  font-size: 1.05rem;
}

.live.ok {
  color: #b6e3c0;
}

.live.over {
  color: #ffb4a8;
}

.timer {
  text-align: center;
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 0.55rem;
}

.face-row {
  text-align: center;
  letter-spacing: 0.12em;
  margin: 0.2rem 0;
  font-size: 1.15rem;
}

.result h2 {
  text-align: center;
  margin-top: 1rem;
}

.step {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  font-family: VT323, ui-monospace, monospace;
  font-size: 1.2rem;
  margin: 0.15rem 0;
}

.step.person {
  color: #f7f1e0;
  margin-top: 0.6rem;
}

.step.rule,
.step.muted {
  color: #c3d2c8;
}

.step.total {
  color: #f1d48a;
}

.share-label {
  display: block;
  margin-top: 1rem;
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 0.5rem;
  line-height: 1.6;
}

.share {
  display: block;
  width: 100%;
  margin-top: 0.4rem;
  min-height: 6rem;
  font-family: ui-monospace, monospace;
  font-size: 0.9rem;
  background: #0c1612;
  color: #f3efe3;
  border: 2px solid #3d5c4d;
  border-radius: 0;
  padding: 0.6rem;
}

.friend-card-title {
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 0.5rem;
  line-height: 1.6;
}

.muted-copy {
  text-align: center;
}
</style>
