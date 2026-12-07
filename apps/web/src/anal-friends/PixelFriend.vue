<script setup lang="ts">
import { computed } from 'vue'
import type { Face } from '@day26/shared'

const props = defineProps<{
  palette: number
  face?: Face | 'idle'
  size?: number
}>()

const PALETTES = [
  { hair: '#2b1b12', skin: '#e8b58c', shirt: '#c45c26', lip: '#a33b32', outline: '#140c08', eye: '#f7f1e8' },
  { hair: '#1a1410', skin: '#8d5524', shirt: '#2b6cb0', lip: '#7a2e24', outline: '#100804', eye: '#f7f1e8' },
  { hair: '#d4a017', skin: '#f3d1b0', shirt: '#2f9e44', lip: '#c45c6a', outline: '#140c08', eye: '#fffdf8' },
  { hair: '#6b1d1d', skin: '#c68642', shirt: '#6b3fa0', lip: '#8a2f28', outline: '#100804', eye: '#f7f1e8' },
  { hair: '#2c2c2c', skin: '#ffcdb2', shirt: '#e8590c', lip: '#d4485a', outline: '#140c08', eye: '#fffdf8' },
  { hair: '#4a2c6a', skin: '#d08b5b', shirt: '#1d7a7a', lip: '#8a3a32', outline: '#100804', eye: '#f7f1e8' },
  { hair: '#ece4d4', skin: '#6f4e37', shirt: '#c92a2a', lip: '#5c221c', outline: '#100804', eye: '#f7f1e8' },
  { hair: '#1f3d2b', skin: '#f1c27d', shirt: '#d6a53c', lip: '#b44a3c', outline: '#140c08', eye: '#fffdf8' },
  { hair: '#3a2318', skin: '#f4c2a1', shirt: '#3b6d9a', lip: '#c45c6a', outline: '#140c08', eye: '#fffdf8' },
  { hair: '#111111', skin: '#5c3317', shirt: '#d9480f', lip: '#6b241c', outline: '#0a0604', eye: '#f7f1e8' },
  { hair: '#7a4a12', skin: '#e0ac69', shirt: '#862e9c', lip: '#a33b32', outline: '#140c08', eye: '#fffdf8' },
  { hair: '#2a2a2a', skin: '#c68642', shirt: '#0b7285', lip: '#8a2f28', outline: '#100804', eye: '#f7f1e8' },
] as const

function rowsFor(face: Face | 'idle'): string[] {
  const happy = face === 'happy'
  const mad = face === 'mad'
  const sad = face === 'sad'
  const brow = mad ? 'b' : 's'
  const mouth = happy ? 's.mm.s' : mad ? 'sm..ms' : sad ? 's.mm.s' : 'ssmmss'
  const chin = sad ? 's..s' : 'ssss'
  const tear = sad ? 'r' : 's'
  return [
    '................',
    '......hhhh......',
    '.....hhhhhh.....',
    '....hhhhhhhh....',
    '....hhsssshh....',
    `....hs${brow}ss${brow}sh....`,
    '....hswsswsh....',
    `....hs${tear}ssssh....`,
    `.....${mouth}.....`,
    `......${chin}......`,
    '.....tttttt.....',
    '....tttttttt....',
    '....ttt..ttt....',
    '....tt....tt....',
    '....tt....tt....',
    '....tt....tt....',
  ]
}

const pixels = computed(() => {
  const palette = PALETTES[props.palette % PALETTES.length]!
  const out: { x: number; y: number; fill: string }[] = []
  rowsFor(props.face ?? 'idle').forEach((row, y) => {
    for (let x = 0; x < 16; x++) {
      const ch = row[x]
      const fill =
        ch === 'h' ? palette.hair
        : ch === 's' ? palette.skin
        : ch === 't' ? palette.shirt
        : ch === 'w' ? palette.eye
        : ch === 'm' ? palette.lip
        : ch === 'b' ? palette.outline
        : ch === 'r' ? '#3a8fd6'
        : ''
      if (fill) out.push({ x, y, fill })
    }
  })
  return out
})
</script>

<template>
  <svg
    class="sprite"
    :width="size ?? 52"
    :height="size ?? 52"
    viewBox="0 0 16 16"
    shape-rendering="crispEdges"
    aria-hidden="true"
  >
    <rect
      v-for="(p, i) in pixels"
      :key="i"
      :x="p.x"
      :y="p.y"
      width="1"
      height="1"
      :fill="p.fill"
    />
  </svg>
</template>

<style scoped>
.sprite {
  display: block;
  image-rendering: pixelated;
}
</style>
