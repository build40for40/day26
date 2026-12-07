<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Design, NumberRange } from './design'

const props = defineProps<{
  kind: Design['maths']
  first: number
  second: number
  range: NumberRange
  icon: string
}>()

const spots = [
  [], [5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9],
]
const moved = ref(false)
const counted = ref<number[]>([])
const remaining = computed(() => props.kind === 'subtract' ? props.first - props.second : props.first)

function count(block: number) {
  if (!counted.value.includes(block)) counted.value.push(block)
}
</script>

<template>
  <div class="block-board">
    <template v-if="kind === 'spot'">
      <div class="spot-grid" aria-hidden="true">
        <span v-for="position in 9" :key="position" :class="{ block: spots[first]?.includes(position) }">
          {{ spots[first]?.includes(position) ? icon : '' }}
        </span>
      </div>
      <p class="block-hint">Look for a pattern, like the dots on a dice.</p>
    </template>
    <template v-else-if="kind === 'make'">
      <div class="number-frame" aria-hidden="true">
        <span v-for="block in range" :key="block" class="frame-space" :class="{ block: block <= first }">
          {{ block <= first ? icon : '' }}
        </span>
      </div>
      <p class="block-hint">How many empty spaces can you see?</p>
    </template>
    <div v-else-if="kind === 'compare'" class="compare-board">
      <div v-for="[label, blocks] in [['Top', first], ['Bottom', second]] as const" :key="label" class="compare-row">
        <strong>{{ label }}</strong>
        <span class="number-frame" :aria-label="`${blocks} blocks`" role="img">
          <span v-for="block in range" :key="block" class="frame-space" :class="{ block: block <= blocks }">
            {{ block <= blocks ? icon : '' }}
          </span>
        </span>
      </div>
    </div>
    <div v-else-if="kind === 'count'" class="block-row count-row">
      <button
        v-for="block in first"
        :key="block"
        type="button"
        class="block"
        :class="{ marked: counted.includes(block) }"
        :aria-label="`Block ${block}`"
        :aria-pressed="counted.includes(block)"
        @click="count(block)"
      >
        <span aria-hidden="true">{{ icon }}</span>
        <small v-if="counted.includes(block)" aria-hidden="true">{{ counted.indexOf(block) + 1 }}</small>
      </button>
    </div>
    <div v-else class="block-row" :class="{ joined: moved || kind === 'subtract' }" aria-hidden="true">
      <span class="train">
        <span v-for="block in remaining" :key="block" class="block">{{ icon }}</span>
      </span>
      <span v-if="kind === 'add'" class="join-sign" :class="{ folded: moved }">+</span>
      <Transition name="take-away">
        <span v-if="kind === 'add' || !moved" class="train other" :class="{ leaving: kind === 'subtract' }">
          <span v-for="block in second" :key="block" class="block">{{ icon }}</span>
        </span>
      </Transition>
    </div>
    <p v-if="kind === 'count'" class="block-hint" role="status">
      {{ counted.length ? `${counted.length} counted` : 'Tap the blocks to count them.' }}
    </p>
    <div v-else-if="kind === 'add' || kind === 'subtract'" class="move-controls">
      <button type="button" :disabled="moved" @click="moved = true">
        {{ kind === 'add' ? 'Join the blocks' : `Take away ${second}` }}
      </button>
      <button v-if="moved" type="button" class="again" @click="moved = false">Show again</button>
    </div>
  </div>
</template>

<style scoped>
.block-board { margin: .9rem 0; }
.block-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: .27rem;
  min-height: 3.5rem;
}
.count-row, .train, .block-row { flex-wrap: wrap; }
.train { display: inline-flex; justify-content: center; gap: .12rem; }
.spot-grid, .number-frame { display: grid; justify-content: center; gap: .15rem; margin: 0 auto; width: max-content; max-width: 100%; }
.spot-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.spot-grid > span { min-width: clamp(1.95rem, 9vw, 2.8rem); aspect-ratio: 1; }
.number-frame { grid-template-columns: repeat(5, minmax(0, 1fr)); }
.frame-space {
  min-width: clamp(1.95rem, 9vw, 2.8rem);
  aspect-ratio: 1;
  border: 1px dashed currentColor;
  border-radius: .4rem;
}
.number-frame .block, .spot-grid .block { width: 100%; height: auto; }
.compare-board { display: grid; gap: .45rem; }
.compare-row { display: grid; grid-template-columns: 3.5rem minmax(0, 1fr); align-items: center; justify-items: start; gap: .2rem; width: max-content; margin: 0 auto; }
.compare-row .number-frame { margin: 0; }

.block {
  position: relative;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  width: clamp(2.2rem, 11.7vw, 3.3rem);
  height: clamp(2.2rem, 11.7vw, 3.3rem);
  min-height: 0;
  padding: 0;
  border: 2px solid #bd6f36;
  border-bottom-width: 5px;
  border-radius: .45rem;
  background: linear-gradient(#fff1cd 0 18%, #ffd691 19% 100%);
  color: #432611;
  font-size: clamp(1.15rem, 5.6vw, 1.85rem);
  line-height: 1;
}
button.block { cursor: pointer; }
.other .block { background: linear-gradient(#e8d8ff 0 18%, #caaef4 19% 100%); border-color: #7751a3; }
.leaving .block { background: linear-gradient(#ffe0ee 0 18%, #f3adcc 19% 100%); border-color: #a54e75; }
.marked { background: #cbeebd; border-color: #4f8452; }
.block small {
  position: absolute;
  right: -.25rem;
  top: -.32rem;
  width: 1.05rem;
  height: 1.05rem;
  display: grid;
  place-items: center;
  border-radius: 50%;
  font: 800 .68rem system-ui, sans-serif;
  background: #24472c;
  color: #fff;
}
.joined { gap: .12rem; }
.join-sign { width: .8rem; opacity: 1; transition: opacity .25s, width .25s; font-weight: 900; }
.join-sign.folded { width: 0; opacity: 0; overflow: hidden; }
.take-away-enter-active, .take-away-leave-active { transition: opacity .3s ease, transform .3s ease; }
.take-away-enter-from, .take-away-leave-to { opacity: 0; transform: translateY(1rem) rotate(8deg); }
.block-hint { min-height: 1.65rem; margin: .4rem 0 0; font-weight: 700; }
.move-controls { display: flex; justify-content: center; flex-wrap: wrap; gap: .45rem; margin-top: .45rem; }
.move-controls button { width: auto; min-height: 2.75rem; padding: .4rem .8rem; background: #fff8e7; color: #36244f; font-size: .88rem; }
.move-controls .again { text-decoration: underline; }
@media (prefers-reduced-motion: reduce) {
  .take-away-enter-active, .take-away-leave-active, .join-sign { transition: none; }
}
</style>
