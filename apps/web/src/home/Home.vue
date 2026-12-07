<script setup lang="ts">
import { londonDate, londonDateLabel } from '@day26/shared'

const base = import.meta.env.BASE_URL
const today = londonDateLabel(londonDate())
const games = [
  { href: `${base}pub/`, name: 'Pub game', blurb: 'Add up the drink orders before the queue fills.' },
  { href: `${base}flash/`, name: 'Flash', blurb: 'Hold to peek, then do the maths. Five rounds, fastest total wins.', featured: true },
  { href: `${base}anal-friends/`, name: 'Anal Friends', blurb: 'Split the bill so every friend is happy.' },
]
</script>

<template>
  <main>
    <h1>Rusty mental maths</h1>
    <p class="muted">Keep your head for numbers fresh. Today is {{ today }} (London).</p>
    <a v-for="game in games" :key="game.href" :href="game.href" class="card game" :class="{ flash: game.featured }">
      <strong>{{ game.name }}</strong>
      <span class="muted">{{ game.blurb }}</span>
    </a>
  </main>
</template>

<style scoped>
.game {
  display: block;
  color: inherit;
  text-decoration: none;
}
.game.flash {
  background: radial-gradient(ellipse at top, #624624, transparent 75%), #111725;
  border-color: #ad8251;
  color: #f2d5a2;
}
.game.flash span { color: #ede0c8; }
.game strong {
  display: block;
  font-size: 1.15rem;
}
</style>
