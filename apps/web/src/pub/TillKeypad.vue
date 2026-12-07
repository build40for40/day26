<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { formatPounds } from '@day26/shared'

const MAX_DIGITS = 5

const props = withDefaults(defineProps<{ disabled?: boolean }>(), { disabled: false })
const digits = defineModel<string>({ required: true })
const emit = defineEmits<{ serve: [pence: number] }>()

const local = ref(digits.value)
watch(
  digits,
  (v) => {
    local.value = v
  },
  { flush: 'sync' },
)

const display = computed(() => formatPounds(Number(local.value || '0')))

function setDigits(next: string) {
  local.value = next
  digits.value = next
}

function press(key: string) {
  if (props.disabled) return
  if (key === 'C') setDigits('')
  else if (key === '⌫') setDigits(local.value.slice(0, -1))
  else if (key === '.00') {
    if (local.value.length > 0 && local.value.length + 2 <= MAX_DIGITS) {
      setDigits(local.value + '00')
    }
  } else if (local.value.length < MAX_DIGITS) {
    setDigits((local.value + key).replace(/^0+/, ''))
  }
}

function submit() {
  if (props.disabled || !local.value) return
  emit('serve', Number(local.value))
  nextTick(() => {
    local.value = digits.value
  })
}

function onKeydown(e: KeyboardEvent) {
  if (props.disabled || e.metaKey || e.ctrlKey || e.altKey) return
  const target = e.target as HTMLElement | null
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return

  if (e.key >= '0' && e.key <= '9') {
    e.preventDefault()
    press(e.key)
  } else if (e.key === 'Backspace') {
    e.preventDefault()
    press('⌫')
  } else if (e.key === 'Escape' || e.key === 'c' || e.key === 'C') {
    e.preventDefault()
    press('C')
  } else if (e.key === 'Enter') {
    e.preventDefault()
    submit()
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <section class="till" aria-label="Till">
    <output class="display" aria-live="polite">{{ display }}</output>
    <div class="keys">
      <button type="button" class="secondary" :disabled="disabled" @click="press('1')">1</button>
      <button type="button" class="secondary" :disabled="disabled" @click="press('2')">2</button>
      <button type="button" class="secondary" :disabled="disabled" @click="press('3')">3</button>
      <button type="button" class="secondary key-fn" :disabled="disabled" aria-label="Delete" @click="press('⌫')">
        ⌫
      </button>

      <button type="button" class="secondary" :disabled="disabled" @click="press('4')">4</button>
      <button type="button" class="secondary" :disabled="disabled" @click="press('5')">5</button>
      <button type="button" class="secondary" :disabled="disabled" @click="press('6')">6</button>
      <button type="button" class="secondary key-fn" :disabled="disabled" aria-label="Clear" @click="press('C')">
        C
      </button>

      <button type="button" class="secondary" :disabled="disabled" @click="press('7')">7</button>
      <button type="button" class="secondary" :disabled="disabled" @click="press('8')">8</button>
      <button type="button" class="secondary" :disabled="disabled" @click="press('9')">9</button>
      <button type="button" class="serve-btn" :disabled="disabled || !local" @click="submit">Serve</button>

      <button type="button" class="secondary key-zero" :disabled="disabled" @click="press('0')">0</button>
      <button
        type="button"
        class="secondary key-oo"
        :disabled="disabled"
        aria-label="Double zero"
        @click="press('.00')"
      >
        .00
      </button>
    </div>
  </section>
</template>

<style scoped>
.till {
  display: grid;
  gap: 0.3rem;
}
.display {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding: clamp(0.22rem, 0.7dvh, 0.45rem) 0.65rem;
  border-radius: 0.6rem;
  background: #1a1210;
  color: #9be27a;
  font: 700 clamp(1.25rem, 2.5dvh, 1.65rem) / 1.15 ui-monospace, monospace;
  font-variant-numeric: tabular-nums;
  text-align: right;
  border: 2px solid #3c2618;
}
.keys {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-template-rows: repeat(4, minmax(0, 1fr));
  gap: 0.3rem;
}
.keys button {
  min-height: clamp(2.05rem, 4.7dvh, 2.85rem);
  padding: 0.25rem 0.35rem;
  font-size: clamp(1rem, 1.9dvh, 1.18rem);
  border-radius: 0.6rem;
  touch-action: manipulation;
}
.keys .key-fn,
.keys .key-oo {
  font-size: clamp(0.92rem, 1.75dvh, 1.08rem);
}
.key-zero {
  grid-column: 1 / 3;
}
.keys .serve-btn {
  grid-column: 4;
  grid-row: 3 / 5;
  height: auto;
  min-height: 0;
  padding: 0.3rem 0.25rem;
  font-size: clamp(0.95rem, 1.8dvh, 1.12rem);
}
</style>
