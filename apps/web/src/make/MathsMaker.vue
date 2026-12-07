<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import HeroOutfit from './HeroOutfit.vue'
import MakerChoices from './MakerChoices.vue'
import NumberBlocks from './NumberBlocks.vue'
import { heroes, loadDesign, makeQuestion, maths, objects, outfits, ranges, rewards, saveDesign, worlds } from './design'

const home = import.meta.env.BASE_URL
const d = ref(loadDesign())
watch(d, saveDesign, { deep: true })

const steps = ['Pick a world and hero', 'Pick your maths', 'Choose a celebration']
const step = ref(0)
const mode = ref<'make' | 'play' | 'done'>('make')
const heading = ref<HTMLElement | null>(null)
const total = 5
const completed = ref(0)
const question = ref(makeQuestion(d.value.maths, d.value.range))
const wrong = ref<number[]>([])
const correct = ref(false)
const feedback = ref('')
const spoken = typeof window.speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'
const title = computed(() => d.value.name.trim() || `${heroes[d.value.hero].label}’s ${objects[d.value.object].label}`)
const comparisonLabels = ['Top', 'Same', 'Bottom']
const answerLabel = (value: number) => d.value.maths === 'compare' ? comparisonLabels[value] : value
const questionText = computed(() => {
  const { first, second } = question.value
  const item = objects[d.value.object].label.toLowerCase()
  const firstGroup = first === 1 ? item.slice(0, -1) : item
  if (d.value.maths === 'spot') return 'Look at the pattern. How many can you spot at once?'
  if (d.value.maths === 'compare') return 'Which row has more blocks? Top, bottom, or the same?'
  if (d.value.maths === 'make') return `There are ${first}. How many more make ${d.value.range}?`
  if (d.value.maths === 'add') return `You found ${first} ${firstGroup} and then ${second} more. How many altogether?`
  if (d.value.maths === 'subtract') return `You had ${first} ${item}. Take away ${second}. How many are left?`
  return `How many ${item} can you see?`
})

function speak(text: string) {
  if (!spoken) return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'en-GB'
  utterance.rate = .85
  window.speechSynthesis.speak(utterance)
}

function focusHeading() {
  void nextTick(() => heading.value?.focus())
}

function nextStep(delta: number) {
  if (spoken) window.speechSynthesis.cancel()
  step.value += delta
  focusHeading()
}

function resetQuestion(previous?: string) {
  question.value = makeQuestion(d.value.maths, d.value.range, previous)
  wrong.value = []
  correct.value = false
  feedback.value = ''
}

function play() {
  completed.value = 0
  resetQuestion()
  mode.value = 'play'
  focusHeading()
}

function pick(value: number) {
  if (correct.value || wrong.value.includes(value)) return
  if (value !== question.value.answer) {
    wrong.value.push(value)
    feedback.value = d.value.maths === 'spot' ? 'Try again. Look for little groups you already know.'
      : d.value.maths === 'compare' ? 'Try again. Match the blocks in each row.'
      : 'Try again. Count the blocks one by one.'
    return
  }
  correct.value = true
  completed.value += 1
  feedback.value = `That’s right! ${rewards[d.value.reward].label}`
}

function nextQuestion() {
  if (completed.value === total) mode.value = 'done'
  else resetQuestion(question.value.key)
  focusHeading()
}

function edit() {
  if (spoken) window.speechSynthesis.cancel()
  mode.value = 'make'
  step.value = 0
  focusHeading()
}

onBeforeUnmount(() => { if (spoken) window.speechSynthesis.cancel() })
</script>

<template>
  <main class="maker">
    <a class="back-to-games" :href="home">← All maths games</a>
    <header class="mast">
      <span aria-hidden="true">✦</span>
      <h1>Maths game maker</h1>
    </header>

    <div v-if="mode === 'make'" class="workbench">
      <section class="panel">
        <div class="step-header">
          <p>Step {{ step + 1 }} of {{ steps.length }}</p>
          <button v-if="spoken" class="small" type="button" @click="speak(steps[step] ?? '')">🔊 Read aloud</button>
        </div>
        <h2 ref="heading" tabindex="-1">{{ steps[step] }}</h2>
        <template v-if="step === 0">
          <MakerChoices v-model="d.world" title="Where are we?" :choices="worlds" />
          <MakerChoices v-model="d.hero" title="Who’s the hero?" :choices="heroes">
            <template #picture="{ choiceKey }"><HeroOutfit :world="d.world" :hero="choiceKey" /></template>
          </MakerChoices>
        </template>
        <template v-else-if="step === 1">
          <MakerChoices v-model="d.object" title="What will we count?" :choices="objects" />
          <MakerChoices v-model="d.maths" title="What kind of maths?" :choices="maths" />
          <MakerChoices v-if="d.maths !== 'spot'" v-model="d.range" title="How big are the numbers?" :choices="ranges" />
        </template>
        <template v-else>
          <MakerChoices v-model="d.reward" title="What happens when you get it right?" :choices="rewards" />
          <label for="game-name">Give it a name <span class="optional">(optional)</span></label>
          <input id="game-name" v-model="d.name" :placeholder="title" maxlength="30" autocomplete="off" />
        </template>
        <div class="actions">
          <button v-if="step > 0" class="secondary" type="button" @click="nextStep(-1)">Back</button>
          <button v-if="step < steps.length - 1" type="button" @click="nextStep(1)">Next →</button>
          <button v-else type="button" @click="play">Play my game ▶</button>
        </div>
      </section>
      <aside class="stage preview" :class="d.world" aria-label="Your game preview">
        <p class="preview-label">Your game</p>
        <p class="game-title">{{ title }}</p>
        <div class="world" aria-hidden="true">{{ worlds[d.world].icon }}</div>
        <HeroOutfit class="hero" :world="d.world" :hero="d.hero" />
        <p class="outfit">{{ outfits[d.world][d.hero] }}</p>
        <div class="things" aria-hidden="true"><span v-for="block in 3" :key="block">{{ objects[d.object].icon }}</span></div>
        <p class="combination">{{ worlds[d.world].label }} · {{ maths[d.maths].label }}</p>
      </aside>
    </div>

    <section v-else class="stage play" :class="d.world">
      <div class="play-top">
        <p>{{ mode === 'done' ? '5 of 5 solved' : `Question ${completed + (correct ? 0 : 1)} of ${total}` }}</p>
        <button type="button" class="small" @click="edit">Change my game</button>
      </div>
      <HeroOutfit class="hero" :world="d.world" :hero="d.hero" />
      <h2 ref="heading" tabindex="-1">{{ mode === 'done' ? 'You made a game!' : title }}</h2>
      <template v-if="mode === 'play'">
        <div class="question">
          <p>{{ questionText }}</p>
          <button v-if="spoken" type="button" class="small" @click="speak(questionText)">🔊 Read aloud</button>
        </div>
        <NumberBlocks
          :key="question.key"
          :kind="d.maths"
          :first="question.first"
          :second="question.second"
          :range="d.range"
          :icon="objects[d.object].icon"
        />
        <div class="answers">
          <button v-for="value in question.choices" :key="value" type="button" :disabled="correct || wrong.includes(value)" :class="{ right: correct && value === question.answer }" @click="pick(value)">{{ answerLabel(value) }}</button>
        </div>
        <p v-if="feedback" role="status" class="feedback"><span v-if="correct" class="celebration" aria-hidden="true">{{ rewards[d.reward].icon }}</span> {{ feedback }}</p>
        <button v-if="correct" class="advance" type="button" @click="nextQuestion">{{ completed === total ? 'Finish' : 'Next question →' }}</button>
      </template>
      <template v-else>
        <p class="celebration" aria-hidden="true">{{ rewards[d.reward].icon }}</p>
        <p>You solved five questions in <strong>{{ title }}</strong>.</p>
        <button class="advance" type="button" @click="play">Play again</button>
      </template>
    </section>
  </main>
</template>

<style scoped src="./maker.css"></style>
