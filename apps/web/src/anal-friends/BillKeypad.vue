<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

/**
 * Our own number pad, so the phone's keyboard never pops up and covers the table and receipt.
 * Calculator style: you type 12.50 as 1, 2, ., 5, 0. A keyboard still works on a computer.
 */
const draft = defineModel<string>({ required: true })
const emit = defineEmits<{ settle: [] }>()

const MAX_POUNDS_DIGITS = 4

// The model only catches up after the page re-renders, so quick taps build on this copy instead.
const local = ref(draft.value)
watch(draft, (v) => (local.value = v), { flush: 'sync' })
const set = (v: string) => {
  local.value = v
  draft.value = v
}

function press(key: string) {
  const v = local.value
  if (key === 'del') set(v.slice(0, -1))
  else if (key === '.') {
    if (!v.includes('.')) set((v || '0') + '.')
  } else {
    const [pounds = '', pence] = v.split('.')
    if (pence !== undefined && pence.length >= 2) return
    if (pence === undefined && pounds.length >= MAX_POUNDS_DIGITS) return
    set(v === '0' ? key : v + key)
  }
  if (navigator.vibrate) navigator.vibrate(8)
}

function onKeydown(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (/^[0-9]$/.test(e.key)) press(e.key)
  else if (e.key === '.' || e.key === ',') press('.')
  else if (e.key === 'Backspace') press('del')
  else if (e.key === 'Enter') emit('settle')
  else return
  e.preventDefault()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="pad">
    <output class="display" aria-live="polite" :aria-label="`Your answer £${local || '0'}`">
      <span class="cur">£</span><span v-if="local">{{ local }}</span><span v-else class="placeholder">0.00</span><i class="caret" aria-hidden="true"></i>
    </output>
    <div class="keys">
      <button v-for="k in ['1', '2', '3']" :key="k" type="button" @click="press(k)">{{ k }}</button>
      <button type="button" class="fn" aria-label="Delete" @click="press('del')">⌫</button>
      <button v-for="k in ['4', '5', '6']" :key="k" type="button" @click="press(k)">{{ k }}</button>
      <button type="button" class="fn" aria-label="Decimal point" @click="press('.')">.</button>
      <button v-for="k in ['7', '8', '9']" :key="k" type="button" @click="press(k)">{{ k }}</button>
      <button type="button" class="settle" @click="emit('settle')">Settle</button>
      <button type="button" class="zero" @click="press('0')">0</button>
    </div>
  </div>
</template>

<style scoped>
.pad {
  display: grid;
  gap: 6px;
}
.display {
  display: flex;
  align-items: center;
  min-height: 42px;
  padding: 0 10px;
  background: var(--paper);
  border: 3px solid var(--line);
  font-family: 'IBM Plex Mono', ui-monospace, monospace;
  font-size: 24px;
  color: #1e1e22;
}
.cur {
  margin-right: 6px;
  color: #222;
}
.placeholder {
  color: #9a9a9a;
}
.caret {
  width: 2px;
  height: 26px;
  margin-left: 2px;
  background: #1f5fbf;
  animation: blink 1s steps(1) infinite;
}
@keyframes blink {
  50% {
    opacity: 0;
  }
}
.keys {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-auto-rows: 40px;
  gap: 6px;
}
.keys button {
  border: 3px solid var(--line);
  background: var(--paper);
  color: #1e1e22;
  font-family: 'IBM Plex Mono', ui-monospace, monospace;
  font-size: 22px;
  font-weight: 600;
  box-shadow: 2px 2px 0 var(--line);
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  cursor: pointer;
}
.keys button:active {
  transform: translate(2px, 2px);
  box-shadow: none;
}
.keys button:focus-visible {
  outline: 3px solid var(--mustard);
  outline-offset: 1px;
}
.keys .fn {
  background: #f4f1ec;
  font-size: 26px;
}
.keys .zero {
  grid-column: 1 / 4;
}
.keys .settle {
  grid-column: 4;
  grid-row: 3 / 5;
  background: var(--mustard);
  color: var(--mustard-ink);
  font-family: 'Press Start 2P', ui-monospace, monospace;
  font-size: 10px;
  font-weight: normal;
}
@media (prefers-reduced-motion: reduce) {
  .caret {
    animation: none;
  }
}
</style>
