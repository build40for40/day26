<script setup lang="ts">
import { computed } from 'vue'
import { formatMoney, lineTotal, type Dinner, type Item } from '@day26/shared'

const props = defineProps<{ dinner: Dinner }>()
const d = props.dinner
const num = (x: number) => formatMoney(x, d.city.money, false)
const [y, m, day] = d.date.split('-')
const printedDate = d.city.id === 'nyc' ? `${m}/${day}/${y}` : `${day}/${m}/${y}`

const seats = computed(() =>
  d.friends.map((f, i) => ({ name: f.name, items: d.items.filter((it) => it.owner === i) })),
)
const table = computed(() => d.items.filter((it) => it.owner === null))
const label = (it: Item) => (it.qty > 1 ? `${it.qty} × ${it.name}` : it.name)
const price = (it: Item) => (it.price === 0 ? 'FREE' : num(lineTotal(it)))
const bars = Array.from({ length: 34 }, (_, i) => 1 + ((i * 7 + d.number * 3) % 3))
</script>

<template>
  <div class="paper-shadow">
    <article class="receipt" aria-label="The receipt">
      <header>
        <p class="shop">{{ d.restaurant }}</p>
        <p>{{ d.address }}</p>
        <p class="split"><span>{{ printedDate }}</span><span>{{ d.time }}</span></p>
        <p class="split"><span>TABLE {{ d.tableNo }}</span><span>GUESTS {{ d.friends.length }}</span></p>
        <p class="split"><span>SERVER: {{ d.server }}</span><span>CHK {{ 4000 + d.number * 17 }}</span></p>
      </header>
      <hr />
      <section v-for="(s, i) in seats" :key="i" class="seat">
        <p class="who">SEAT {{ i + 1 }} · {{ s.name.toUpperCase() }}</p>
        <p v-for="(it, j) in s.items" :key="j" class="line"><span>{{ label(it) }}</span><span>{{ price(it) }}</span></p>
      </section>
      <section class="seat">
        <p class="who">FOR THE TABLE</p>
        <p v-for="(it, j) in table" :key="j" class="line"><span>{{ label(it) }}</span><span>{{ price(it) }}</span></p>
      </section>
      <hr />
      <p class="line"><span>SUBTOTAL</span><span>{{ num(d.solution.itemsSubtotal) }}</span></p>
      <p v-for="([l, a], j) in d.solution.extras" :key="j" class="line"><span>{{ l }}</span><span>{{ num(a) }}</span></p>
      <hr class="double" />
      <p class="line total"><span>TOTAL</span><span>{{ formatMoney(d.solution.total, d.city.money) }}</span></p>
      <hr />
      <footer>
        <p>THANK YOU, COME AGAIN</p>
        <p>NAMES SCRIBBLED ON BY YOUR SERVER</p>
        <div class="barcode" aria-hidden="true"><i v-for="(w, j) in bars" :key="j" :style="{ width: `${w}px` }"></i></div>
        <p>*** CUSTOMER COPY ***</p>
      </footer>
    </article>
  </div>
</template>

<style scoped>
.paper-shadow {
  filter: drop-shadow(0 6px 0 rgba(0, 0, 0, 0.35));
  margin: 18px 0;
}
.receipt {
  --zig: 9px;
  background:
    repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.018) 0 1px, transparent 1px 3px),
    var(--paper);
  color: var(--print);
  font-family: 'IBM Plex Mono', ui-monospace, 'Courier New', monospace;
  font-size: 14px;
  line-height: 1.45;
  padding: calc(var(--zig) + 18px) 18px calc(var(--zig) + 20px);
  mask:
    conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / calc(2 * var(--zig)) 51% repeat-x,
    conic-gradient(from 135deg at top, #0000, #000 1deg 89deg, #0000 90deg) top / calc(2 * var(--zig)) 51% repeat-x;
  text-shadow: 0 0 0.4px rgba(60, 60, 66, 0.5);
}
p {
  margin: 0;
}
header,
footer {
  text-align: center;
  font-size: 13px;
}
.shop {
  font-weight: 600;
  font-size: 16px;
  letter-spacing: 0.06em;
  margin-bottom: 2px;
  color: #38383d;
}
.split {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
hr {
  border: 0;
  border-top: 2px dashed #b9b9bd;
  margin: 10px 0;
}
hr.double {
  border-top: 4px double #9d9da2;
}
.seat {
  margin-bottom: 8px;
}
.who {
  font-weight: 600;
  color: #6b6b70;
  font-size: 13px;
}
.line {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding-left: 8px;
}
.line span:last-child {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.line:not(.seat .line) {
  padding-left: 0;
}
.total {
  font-size: 19px;
  font-weight: 600;
  color: #2f2f33;
}
footer p {
  opacity: 0.75;
}
.barcode {
  display: flex;
  justify-content: center;
  gap: 2px;
  height: 38px;
  margin: 10px 0 6px;
}
.barcode i {
  display: block;
  background: #444449;
}
</style>
