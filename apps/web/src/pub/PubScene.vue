<script setup lang="ts">
import { onMounted, ref } from 'vue'

const WIDTH = 240
const HEIGHT = 180

const canvas = ref<HTMLCanvasElement>()

// Blocked-out room until the generated background lands: bar across the top third, door at the bottom.
function drawBlockout(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#3b2418'
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  ctx.fillStyle = '#6e1f2a'
  ctx.fillRect(40, 70, 160, 90)
  ctx.fillStyle = '#2a1a12'
  ctx.fillRect(0, 0, WIDTH, 34)
  ctx.fillStyle = '#b8742f'
  ctx.fillRect(12, 34, WIDTH - 24, 22)
  ctx.fillStyle = '#e0b85c'
  for (let x = 40; x < WIDTH - 30; x += 28) ctx.fillRect(x, 28, 4, 8)
  ctx.fillStyle = '#1a1210'
  ctx.fillRect(WIDTH / 2 - 14, HEIGHT - 10, 28, 10)
}

onMounted(() => {
  const ctx = canvas.value?.getContext('2d')
  if (ctx) drawBlockout(ctx)
})
</script>

<template>
  <canvas ref="canvas" :width="WIDTH" :height="HEIGHT" class="scene" aria-label="The pub" />
</template>

<style scoped>
.scene {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  image-rendering: pixelated;
  border-radius: 0.5rem;
  background: #1a1210;
}
</style>
