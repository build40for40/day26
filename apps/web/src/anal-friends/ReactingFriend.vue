<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import type { Look } from '@day26/shared'
import PixelFriend from './PixelFriend.vue'
import type { Mood, Pose } from './sprite'

/**
 * A friend at the table who reacts to your answer, frame by frame like an old Nintendo game.
 * cheer: arms up and a couple of jumps, then a happy bounce now and then.
 * doh: rears back and slams their head on the table, then sighs face down.
 * wince: winces, then shakes their head every so often.
 */
export type Reaction = 'wait' | 'cheer' | 'doh' | 'wince'

const props = defineProps<{ look: Look; party?: boolean; reaction: Reaction; delay?: number }>()

interface Frame {
  pose: Pose
  mood: Mood
  /** Nudges in screen pixels. A sprite pixel is about 3. */
  dx?: number
  dy?: number
  sweat?: boolean
  ms: number
}

const U = 3
const TIMELINES: Record<Exclude<Reaction, 'wait'>, { intro: Frame[]; idle: Frame[] }> = {
  cheer: {
    intro: [
      { pose: 'rest', mood: 'happy', ms: 70 },
      { pose: 'half', mood: 'happy', ms: 90 },
      { pose: 'up', mood: 'happy', dy: -3 * U, ms: 120 },
      { pose: 'up', mood: 'happy', dy: -1 * U, ms: 80 },
      { pose: 'half', mood: 'happy', ms: 90 },
      { pose: 'up', mood: 'happy', dy: -3 * U, ms: 120 },
      { pose: 'up', mood: 'happy', dy: -1 * U, ms: 80 },
    ],
    idle: [
      { pose: 'half', mood: 'happy', ms: 1500 },
      { pose: 'up', mood: 'happy', dy: -2 * U, ms: 140 },
      { pose: 'up', mood: 'happy', ms: 110 },
      { pose: 'up', mood: 'happy', dy: -2 * U, ms: 140 },
      { pose: 'half', mood: 'happy', ms: 110 },
    ],
  },
  doh: {
    intro: [
      { pose: 'rest', mood: 'sad', ms: 120 },
      { pose: 'rest', mood: 'sad', dy: -2 * U, ms: 140 },
      { pose: 'down', mood: 'sad', dy: 1 * U, ms: 70 },
      { pose: 'down', mood: 'sad', ms: 90 },
      { pose: 'down', mood: 'sad', sweat: true, ms: 600 },
    ],
    idle: [
      { pose: 'down', mood: 'sad', ms: 1700 },
      { pose: 'down', mood: 'sad', dy: -1 * U, ms: 170 },
      { pose: 'down', mood: 'sad', ms: 150 },
      { pose: 'down', mood: 'sad', dy: -1 * U, ms: 170 },
      { pose: 'down', mood: 'sad', sweat: true, ms: 500 },
    ],
  },
  wince: {
    intro: [
      { pose: 'rest', mood: 'neutral', ms: 260 },
      { pose: 'rest', mood: 'sad', dy: 1 * U, ms: 120 },
    ],
    idle: [
      { pose: 'rest', mood: 'sad', ms: 1800 },
      { pose: 'rest', mood: 'sad', dx: -U, ms: 110 },
      { pose: 'rest', mood: 'sad', dx: U, ms: 110 },
      { pose: 'rest', mood: 'sad', dx: -U, ms: 110 },
      { pose: 'rest', mood: 'sad', ms: 110 },
    ],
  },
}
const WAITING: Frame = { pose: 'rest', mood: 'neutral', ms: 0 }

const frame = ref<Frame>(WAITING)
let timer: number | undefined
const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function play(reaction: Reaction) {
  window.clearTimeout(timer)
  if (reaction === 'wait') {
    frame.value = WAITING
    return
  }
  const { intro, idle } = TIMELINES[reaction]
  // Reduced motion: straight to where the reaction ends up, standing still.
  if (reduced) {
    frame.value = { ...intro.at(-1)!, dx: 0, dy: 0 }
    return
  }
  const run = (frames: Frame[], i: number) => {
    if (i >= frames.length) return run(idle, 0)
    frame.value = frames[i]!
    timer = window.setTimeout(() => run(frames, i + 1), frames[i]!.ms)
  }
  frame.value = reaction === 'cheer' ? { ...WAITING, mood: 'happy' } : WAITING
  timer = window.setTimeout(() => run(intro, 0), props.delay ?? 0)
}

watch(() => props.reaction, play, { immediate: true })
onBeforeUnmount(() => window.clearTimeout(timer))
</script>

<template>
  <PixelFriend
    :look="look"
    :mood="frame.mood"
    :party="party"
    :pose="frame.pose"
    :sweat="frame.sweat"
    :style="{ transform: `translate(calc(-50% + ${frame.dx ?? 0}px), ${frame.dy ?? 0}px)` }"
  />
</template>
