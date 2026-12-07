<script setup lang="ts">
import { computed, ref } from 'vue'
import { PUB_MENU, formatPounds, pubOrderTotal, type PubOrder } from '@day26/shared'
import PubScene from './PubScene.vue'
import TillKeypad from './TillKeypad.vue'

const home = import.meta.env.BASE_URL

const drink = (id: string) => PUB_MENU.find((d) => d.id === id)!

// Sample tickets until the daily order generator exists.
const orders = ref<PubOrder[]>([
  { lines: [{ drink: drink('ale'), quantity: 2 }, { drink: drink('coke'), quantity: 1 }] },
  { lines: [{ drink: drink('lime-soda'), quantity: 1 }] },
  { lines: [{ drink: drink('wine-bottle'), quantity: 1 }, { drink: drink('ale'), quantity: 1 }] },
])
const selected = ref(0)
const entry = ref('')
const takings = ref(0)
const feedback = ref('')

const selectedOrder = computed(() => orders.value[selected.value])

function serve(pence: number) {
  const order = selectedOrder.value
  if (!order) return
  if (pence !== pubOrderTotal(order)) {
    feedback.value = 'Not quite. Try again.'
    return
  }
  takings.value += pence
  orders.value.splice(selected.value, 1)
  selected.value = 0
  entry.value = ''
  feedback.value = 'Cheers!'
}
</script>

<template>
  <main class="pub">
    <header class="top">
      <a :href="home">All games</a>
      <strong>Pub game</strong>
      <span class="takings">{{ formatPounds(takings) }}</span>
    </header>

    <PubScene />

    <section class="tickets" aria-label="Orders">
      <button
        v-for="(order, i) in orders"
        :key="i"
        type="button"
        class="ticket secondary"
        :class="{ selected: i === selected }"
        :aria-pressed="i === selected"
        @click="selected = i"
      >
        <span v-for="line in order.lines" :key="line.drink.id" class="line">
          <span>{{ line.quantity }} × {{ line.drink.name }}</span>
          <span>{{ formatPounds(line.drink.pence) }}</span>
        </span>
      </button>
      <p v-if="!orders.length" class="muted">No orders waiting.</p>
    </section>

    <p class="muted feedback" aria-live="polite">{{ feedback }}</p>

    <TillKeypad v-model="entry" @serve="serve" />
  </main>
</template>

<style scoped>
.pub {
  display: grid;
  gap: 0.75rem;
}
.top {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.5rem;
}
.takings {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.tickets {
  display: flex;
  gap: 0.5rem;
  overflow-x: auto;
  min-height: 5.5rem;
}
.ticket {
  flex: 0 0 auto;
  width: auto;
  min-width: 9rem;
  max-width: 12rem;
  display: grid;
  align-content: start;
  gap: 0.125rem;
  padding: 0.5rem 0.75rem;
  font-size: 0.85rem;
  font-weight: 400;
  text-align: left;
}
.ticket.selected {
  outline: 3px solid var(--accent);
  outline-offset: -3px;
}
.line {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
}
.feedback {
  min-height: 1.5rem;
  margin: 0;
}
</style>
