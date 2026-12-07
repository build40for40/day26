<script setup lang="ts">
import { computed } from 'vue'
import { formatPounds } from '@day26/shared'

const MAX_DIGITS = 5

const digits = defineModel<string>({ required: true })
const emit = defineEmits<{ serve: [pence: number] }>()

const display = computed(() => formatPounds(Number(digits.value || '0')))
const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫']

function press(key: string) {
  if (key === 'C') digits.value = ''
  else if (key === '⌫') digits.value = digits.value.slice(0, -1)
  else if (digits.value.length < MAX_DIGITS) digits.value = (digits.value + key).replace(/^0+/, '')
}
</script>

<template>
  <section class="till" aria-label="Till">
    <output class="display" aria-live="polite">{{ display }}</output>
    <div class="keys">
      <button v-for="key in keys" :key="key" type="button" class="secondary" @click="press(key)">{{ key }}</button>
    </div>
    <button type="button" :disabled="!digits" @click="emit('serve', Number(digits))">Serve</button>
  </section>
</template>

<style scoped>
.till {
  display: grid;
  gap: 0.5rem;
}
.display {
  display: block;
  padding: 0.5rem 0.75rem;
  border-radius: 0.75rem;
  background: #1a1210;
  color: #9be27a;
  font: 700 1.75rem/1.2 ui-monospace, monospace;
  text-align: right;
}
.keys {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
}
.keys button {
  font-size: 1.25rem;
}
</style>
