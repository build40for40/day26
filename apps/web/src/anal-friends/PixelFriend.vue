<script setup lang="ts">
import { computed } from 'vue'
import type { Look } from '@day26/shared'
import { spritePixels, SPRITE_H, SPRITE_W, type Mood, type Pose } from './sprite'

const props = defineProps<{ look: Look; mood: Mood; party?: boolean; pose?: Pose; sweat?: boolean }>()
const runs = computed(() => spritePixels(props.look, props.mood, props.party ?? false, props.pose ?? 'rest', props.sweat ?? false))
</script>

<template>
  <svg :viewBox="`0 0 ${SPRITE_W} ${SPRITE_H}`" shape-rendering="crispEdges" aria-hidden="true">
    <rect v-for="(r, i) in runs" :key="i" :x="r.x" :y="r.y" :width="r.w" height="1" :fill="r.c" />
  </svg>
</template>
