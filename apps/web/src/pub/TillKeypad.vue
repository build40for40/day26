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
const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫']

function setDigits(next: string) {
  local.value = next
  digits.value = next
}

function press(key: string) {
  if (props.disabled) return
  if (key === 'C') setDigits('')
  else if (key === '⌫') setDigits(local.value.slice(0, -1))
  else if (local.value.length < MAX_DIGITS) setDigits((local.value + key).replace(/^0+/, ''))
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
    <div class="till-top">
      <output class="display" aria-live="polite">{{ display }}</output>
      <button type="button" class="serve-btn" :disabled="disabled || !local" @click="submit">Serve</button>
    </div>
    <div class="keys">
      <button
        v-for="key in keys"
        :key="key"
        type="button"
        class="secondary"
        :disabled="disabled"
        :aria-label="key === 'C' ? 'Clear' : key === '⌫' ? 'Delete' : key"
        @click="press(key)"
      >
        {{ key }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.till {
  display: grid;
  gap: 0.35rem;
}
.till-top {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.4rem;
  align-items: stretch;
}
.display {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding: 0.35rem 0.65rem;
  border-radius: 0.65rem;
  background: #1a1210;
  color: #9be27a;
  font: 700 1.55rem/1.1 ui-monospace, monospace;
  font-variant-numeric: tabular-nums;
  text-align: right;
  border: 2px solid #3c2618;
}
.serve-btn {
  width: auto;
  min-height: 2.75rem;
  padding: 0 1.25rem;
  touch-action: manipulation;
}
.keys {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.35rem;
}
.keys button {
  min-height: 2.45rem;
  padding: 0.35rem 0.5rem;
  font-size: 1.15rem;
  touch-action: manipulation;
}
</style>
