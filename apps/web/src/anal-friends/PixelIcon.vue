<script setup lang="ts">
import { computed } from 'vue'
import { iconRuns, type IconName } from './icons'

const props = defineProps<{ name: IconName }>()
const runs = computed(() => iconRuns(props.name))
</script>

<template>
  <svg class="px-icon" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">
    <rect v-for="(r, i) in runs" :key="i" :x="r.x" :y="r.y" :width="r.w" height="1" :fill="r.c" />
  </svg>
</template>

<style scoped>
.px-icon {
  display: inline-block;
  width: 1.1em;
  height: 1.1em;
  vertical-align: -0.18em;
}
</style>
