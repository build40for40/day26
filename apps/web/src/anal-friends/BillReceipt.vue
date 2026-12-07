<script setup lang="ts">
import { computed } from 'vue'
import { formatMoney, lineTotal, type Line, type Round } from '@day26/shared'

const props = defineProps<{ round: Round; date: string; index: number }>()
// Taps on the invisible spot under the total, for the testing reset.
const emit = defineEmits<{ secret: [] }>()
const num = (x: number) => formatMoney(x, undefined, false)
const printedDate = computed(() => props.date.split('-').reverse().join('/'))
const total = computed(() => props.round.lines.reduce((a, l) => a + lineTotal(l), 0))
const label = (l: Line) => (l.qty > 1 ? `${l.qty} × ${l.name}` : l.name)
// When the total is the question, a several-of line shows the unit price, so there's a multiplication to do.
const price = (l: Line) => (l.qty > 1 && !props.round.showTotal ? `@ ${num(l.price)}` : num(lineTotal(l)))
// Who had what is scribbled on in biro, like at a real table, each at its own slight angle.
const tilt = (j: number) => ({ transform: `rotate(${[-5, 3, -2, 4, -4, 2][j % 6]}deg)` })
const bars = computed(() => Array.from({ length: 30 }, (_, i) => 1 + ((i * 7 + props.index * 5) % 3)))
</script>

<template>
  <div class="paper-shadow">
    <article class="receipt" aria-label="The receipt">
      <header>
        <p class="shop">{{ round.place.toUpperCase() }}</p>
        <p>LONDON · {{ printedDate }}</p>
      </header>
      <hr />
      <p v-for="(l, j) in round.lines" :key="j" class="line">
        <span>{{ label(l) }}<span v-if="l.who" class="biro" :style="tilt(j)">{{ l.who }}</span></span>
        <span class="amt">{{ price(l) }}</span>
      </p>
      <template v-if="round.showTotal">
        <hr class="double" />
        <p class="line total"><span>TOTAL</span><span class="amt">£{{ num(total) }}</span></p>
      </template>
      <template v-else>
        <hr />
        <p class="tab">TAB STILL OPEN</p>
      </template>
      <footer>
        <button class="secret" type="button" tabindex="-1" aria-hidden="true" @click="emit('secret')"></button>
        <div class="barcode" aria-hidden="true"><i v-for="(w, j) in bars" :key="j" :style="{ width: `${w}px` }"></i></div>
      </footer>
    </article>
  </div>
</template>

<style scoped>
/* The receipt sits on a red diner tray. */
.paper-shadow {
  margin: 14px 0;
  padding: 12px;
  background: var(--red, #d62128);
  border: 3px solid var(--line);
  box-shadow:
    inset 0 0 0 3px var(--red-dark, #a8141b),
    4px 4px 0 var(--line);
}
.receipt {
  --zig: 9px;
  position: relative;
  background:
    repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.018) 0 1px, transparent 1px 3px),
    var(--paper);
  color: var(--print);
  font-family: 'IBM Plex Mono', ui-monospace, 'Courier New', monospace;
  font-size: 15px;
  line-height: 1.5;
  padding: calc(var(--zig) + 14px) 18px calc(var(--zig) + 12px);
  mask:
    conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / calc(2 * var(--zig)) 51% repeat-x,
    conic-gradient(from 135deg at top, #0000, #000 1deg 89deg, #0000 90deg) top / calc(2 * var(--zig)) 51% repeat-x;
  text-shadow: 0 0 0.4px rgba(60, 60, 66, 0.5);
}
p {
  margin: 0;
}
header {
  text-align: center;
  font-size: 13px;
}
.shop {
  font-weight: 600;
  font-size: 16px;
  letter-spacing: 0.06em;
  color: #38383d;
}
hr {
  border: 0;
  border-top: 2px dashed #b9b9bd;
  margin: 10px 0;
}
hr.double {
  border-top: 4px double #9d9da2;
}
.line {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.biro {
  display: inline-block;
  margin-left: 8px;
  font-family: 'Caveat', 'Segoe Print', 'Bradley Hand', cursive;
  font-weight: 600;
  font-size: 21px;
  line-height: 0;
  color: #1f45b5;
  text-shadow: none;
}
.amt {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.total {
  font-size: 19px;
  font-weight: 600;
  color: #2f2f33;
}
.tab {
  text-align: center;
  font-size: 13px;
  opacity: 0.75;
}
.secret {
  position: absolute;
  left: 0;
  bottom: 0;
  width: 64px;
  height: 64px;
  padding: 0;
  border: 0;
  background: transparent;
  opacity: 0;
  -webkit-tap-highlight-color: transparent;
}
.barcode {
  display: flex;
  justify-content: center;
  gap: 2px;
  height: 30px;
  margin-top: 10px;
}
.barcode i {
  display: block;
  background: #444449;
}
</style>
