<script setup lang="ts">
import { londonDate, londonDateLabel } from '@day26/shared'
import FlashWordmark from '../flash/FlashWordmark.vue'
import flashPortrait from '../flash/flash-portrait.webp'

const base = import.meta.env.BASE_URL
const today = londonDateLabel(londonDate())
const games = [
  { href: `${base}pub/`, name: 'Pub game', blurb: 'Add up the drink orders before the queue fills.' },
  { href: `${base}anal-friends/`, name: 'Anal Friends', blurb: 'Split the bill so every friend is happy.' },
]
</script>

<template>
  <main class="games-landing">
    <header class="masthead">
      <p>40 for 40 <span aria-hidden="true">/</span> Day 26</p>
      <h1>Rusty mental maths</h1>
      <p>Three games to sharpen up. <span class="date">{{ today }} · London</span></p>
    </header>

    <section class="flash-feature" aria-labelledby="flash-title">
      <div class="feature-copy">
        <h2 id="flash-title"><FlashWordmark /></h2>
        <p class="tagline">Quick look. Sharp answer.</p>
        <p>Hold to peek at the numbers, then do the maths from memory. Five rounds, fastest total wins.</p>
        <a class="flash-link" :href="`${base}flash/`">Play Flash <span aria-hidden="true">↗</span></a>
      </div>
      <img :src="flashPortrait" alt="" width="600" height="750" fetchpriority="high" />
    </section>

    <section class="more" aria-labelledby="more-games">
      <h2 id="more-games">More mental maths games</h2>
      <div class="game-list">
        <a v-for="game in games" :key="game.href" :href="game.href" class="game">
          <strong>{{ game.name }} <span aria-hidden="true">↗</span></strong>
          <span>{{ game.blurb }}</span>
        </a>
      </div>
    </section>
  </main>
</template>

<style scoped>
:global(body:has(.games-landing)) {
  background: #0a0e18;
  color: #f5e4c1;
}
.games-landing {
  width: min(100%, 62rem);
  max-width: none;
  margin: 0 auto;
  padding: clamp(1.25rem, 5vw, 3.5rem);
}
.masthead { margin-bottom: 1.5rem; }
.masthead p { color: #cbb998; }
.masthead p:first-child {
  color: #e5bf83;
  font-size: .75rem;
  font-weight: 700;
  letter-spacing: .13em;
  text-transform: uppercase;
}
.masthead h1 {
  margin: .4rem 0;
  font: 400 clamp(2rem, 6vw, 3.75rem) / 1.05 Georgia, serif;
}
.date {
  display: inline-block;
  padding-inline-start: .5em;
  margin-inline-start: .35em;
  border-inline-start: 1px solid #765b3c;
  font-size: .87em;
}
.flash-feature {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, .7fr);
  align-items: end;
  overflow: hidden;
  isolation: isolate;
  border: 3px double #bd945e;
  border-radius: 2.75rem 2.75rem .22rem .22rem;
  background:
    radial-gradient(ellipse 82% 85% at 63% 0, #a16e3780, transparent 78%),
    repeating-linear-gradient(104deg, #101625 0%, #0b101c 14%, #151b29 27%, #101625 38%);
  box-shadow: inset 0 0 3rem #010308aa, 0 12px 32px #0006;
}
.feature-copy {
  align-self: center;
  padding: clamp(1rem, 4vw, 2.75rem) 0 clamp(1.1rem, 4vw, 2.75rem) clamp(1rem, 4vw, 2.75rem);
}
.feature-copy h2 { margin: 0 0 .75rem; font-size: clamp(2.2rem, 8vw, 6.1rem); line-height: 1; }
.feature-copy p { max-width: 28ch; color: #e3d3b7; font-size: clamp(.83rem, 2vw, 1rem); }
.feature-copy .tagline {
  color: #f5e4c1;
  font: 400 clamp(1.1rem, 3vw, 1.85rem) / 1.15 Georgia, serif;
}
.flash-feature img {
  display: block;
  align-self: end;
  width: 100%;
  max-width: 19rem;
  height: auto;
  justify-self: end;
}
.flash-link {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  min-height: 2.75rem;
  margin-top: .65rem;
  padding: .55rem 1rem;
  border-radius: .25rem;
  background: #eed5a8;
  color: #171720;
  font-weight: 700;
  text-decoration: none;
}
.flash-link:hover { background: #ffe7bc; }
.more { margin-top: clamp(1.4rem, 4vw, 2.5rem); }
.more h2 { margin: 0 0 .65rem; font: 400 1.4rem Georgia, serif; }
.game-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; }
.game {
  display: grid;
  align-content: start;
  gap: .3rem;
  padding: 1rem;
  color: #e3d3b7;
  border: 1px solid #57452f;
  border-radius: .3rem;
  background: #131927;
  text-decoration: none;
}
.game:hover { border-color: #d0a570; }
.game strong { display: flex; justify-content: space-between; gap: .3rem; color: #f5e4c1; }
.game strong span { color: #d2ac72; }
a:focus-visible { outline: 2px solid #ffdfab; outline-offset: 4px; }
@media (max-width: 520px) {
  .game-list { grid-template-columns: 1fr; }
  .flash-feature { border-radius: 1.6rem 1.6rem .22rem .22rem; }
  .feature-copy h2 { font-size: clamp(1.8rem, 7.2vw, 2.65rem); }
}
</style>
