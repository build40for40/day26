<script setup lang="ts" generic="Key extends string | number">
import { computed } from 'vue'

type Choice = { icon: string; label: string }
const props = defineProps<{ title: string; choices: Record<Key, Choice> }>()
const entries = computed(() => Object.entries(props.choices).map(([key, choice]) => [
  (typeof selected.value === 'number' ? Number(key) : key) as Key,
  choice as Choice,
] as const))
const selected = defineModel<Key>({ required: true })
</script>

<template>
  <fieldset class="choices">
    <legend>{{ title }}</legend>
    <button
      v-for="[key, choice] in entries"
      :key="key"
      type="button"
      :aria-pressed="selected === key"
      @click="selected = key"
    >
      <span aria-hidden="true"><slot name="picture" :choice-key="key">{{ choice.icon }}</slot></span>
      {{ choice.label }}
    </button>
  </fieldset>
</template>

<style scoped>
.choices {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: .55rem;
  min-width: 0;
  margin: 0 0 1.1rem;
  padding: 0;
  border: 0;
}
legend { font-weight: 800; margin-bottom: .5rem; }
.choices button {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: .2rem;
  min-height: 5.5rem;
  padding: .5rem .18rem;
  background: #fffcf5;
  border: 2px solid #d0c5df;
  color: #281b38;
  line-height: 1.1;
  font-size: clamp(.75rem, 2.8vw, .95rem);
}
.choices button[aria-pressed="true"] {
  background: #eee1ff;
  border-color: #623d9b;
  box-shadow: inset 0 -3px #d7c0f5;
}
.choices button span { font-size: clamp(1.4rem, 6vw, 2rem); }
</style>
