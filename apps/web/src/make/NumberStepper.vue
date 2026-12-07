<script setup lang="ts">
defineProps<{ label: string; value: number; min: number; max: number }>()
defineEmits<{ change: [value: number] }>()
</script>

<template>
  <div class="stepper">
    <span>{{ label }}</span>
    <div class="keys">
      <button type="button" :aria-label="`Less: ${label}`" :disabled="value <= min" @click="$emit('change', value - 1)">−</button>
      <output :aria-label="label">{{ value }}</output>
      <button type="button" :aria-label="`More: ${label}`" :disabled="value >= max" @click="$emit('change', value + 1)">+</button>
    </div>
  </div>
</template>

<style scoped>
.stepper { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: .4rem; font-weight: 750; }
.stepper + .stepper { margin-top: .45rem; }
.keys { display: grid; grid-template-columns: 2.75rem 2.5rem 2.75rem; align-items: center; text-align: center; }
.keys button { min-height: 2.75rem; padding: 0; border-radius: .55rem; background: #eee1ff; color: #45256f; font-size: 1.3rem; }
.keys output { font-size: 1.25rem; }
</style>
