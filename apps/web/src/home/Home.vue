<script setup lang="ts">
import { CAST, londonDate, londonDateLabel } from '@day26/shared'
import PixelFriend from '../anal-friends/PixelFriend.vue'
import FlashWordmark from '../flash/FlashWordmark.vue'
import flashPortrait from '../flash/flash-portrait.webp'
import pondFrog from './pond-frog.webp'
import pubBackground from '../pub/art/pub-background.png'

const base = import.meta.env.BASE_URL
const today = londonDateLabel(londonDate())
const tableGuests = CAST.slice(0, 3)
</script>

<template>
  <main class="games-landing">
    <header class="masthead">
      <div>
        <p class="day">40 for 40 · Day 26 <span>{{ today }} · London</span></p>
        <h1>Get sharper at<br />mental maths.</h1>
        <p class="introduction">Quick arithmetic gets rusty when it’s out of use. Build it back a little at a time, starting with a few sums you can do in your head.</p>
      </div>
      <img :src="pondFrog" alt="" width="720" height="480" />
    </header>

    <section id="grown-up-games" class="grown-up-section" aria-labelledby="grown-up-title">
      <h2 id="grown-up-title" class="section-title">Grown-up games</h2>
      <div class="practice-tips">
        <h3>Three ways to practise</h3>
        <ul>
          <li><strong>Start small.</strong> Do a few easy sums before you try to go faster.</li>
          <li><strong>Break numbers apart.</strong> Make 27 + 16 easier with 27 + 10 + 6.</li>
          <li><strong>Use real totals.</strong> Add a couple of prices or split a bill in your head, then check.</li>
        </ul>
      </div>
      <div class="game-list">
        <article class="game flash">
          <img :src="flashPortrait" alt="" width="600" height="750" />
          <div class="copy">
            <h3><FlashWordmark /></h3>
            <p>Peek at the cards, then do the maths from memory.</p>
            <div class="links">
              <a :href="`${base}flash/`" class="primary">Play Flash <span aria-hidden="true">↗</span></a>
              <a :href="`${base}flash/?practice=1`">Practice round <span aria-hidden="true">↗</span></a>
            </div>
          </div>
        </article>

        <article class="game pub">
          <img class="pub-art" :src="pubBackground" alt="" width="240" height="180" />
          <div class="copy">
            <h3>Pub Maths</h3>
            <p>Add up the drink orders before the queue fills.</p>
            <div class="links"><a :href="`${base}pub/`" class="primary">Play Pub Maths <span aria-hidden="true">↗</span></a></div>
          </div>
        </article>

        <article class="game bill">
          <div class="diner" aria-hidden="true">
            <div class="friends-table">
              <PixelFriend v-for="[name, look] in tableGuests" :key="name" :look="look" mood="happy" />
            </div>
          </div>
          <div class="copy">
            <h3>Anal Friends</h3>
            <p>Split the bill so every friend is happy.</p>
            <div class="links"><a :href="`${base}anal-friends/`" class="primary">Play Anal Friends <span aria-hidden="true">↗</span></a></div>
          </div>
        </article>
      </div>
    </section>
  </main>
</template>

<style scoped>
:global(body:has(.games-landing)) { background: #f7f5ed; color: #232820; }
.games-landing {
  max-width: 69rem;
  padding: clamp(1.2rem, 5vw, 4rem);
  color-scheme: light;
}
.masthead {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
  align-items: end;
  gap: clamp(.25rem, 3vw, 2rem);
}
.masthead img { display: block; width: 100%; height: auto; }
.day {
  color: #4e5c48;
  font-size: .77rem;
  font-weight: 700;
  letter-spacing: .065em;
  text-transform: uppercase;
}
.day span { display: inline-block; margin-left: .55rem; color: #5d6356; font-weight: 400; }
h1 {
  margin: .8rem 0;
  font: 400 clamp(2.3rem, 7.1vw, 5.7rem) / .98 Georgia, serif;
  letter-spacing: -.06em;
}
.introduction { max-width: 50ch; color: #4a5145; font-size: clamp(.95rem, 2.2vw, 1.13rem); }
.grown-up-section { margin-top: clamp(2rem, 6vw, 4.2rem); padding-top: 1.2rem; border-top: 1px solid #c9cbbb; }
.section-title { margin: 0 0 .8rem; font: 400 clamp(1.75rem, 4vw, 2.75rem) / 1.05 Georgia, serif; }
.practice-tips { margin-bottom: 1.35rem; }
.practice-tips h3 { margin: 0 0 .45rem; font-size: 1rem; }
.practice-tips ul, .game-list { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; }
.practice-tips ul { margin: 0; padding: 0; list-style: none; color: #4a5145; font-size: .91rem; }
.practice-tips strong { color: #29342a; }
.game {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: end;
  min-height: 19rem;
  min-width: 0;
  overflow: hidden;
  border-radius: .65rem;
}
.game .copy { z-index: 1; padding: clamp(1rem, 2.4vw, 1.5rem); }
.game h3 { margin: 0; font: 400 clamp(1.55rem, 3.1vw, 2.4rem) / 1.05 Georgia, serif; }
.game p { max-width: 24ch; line-height: 1.35; }
.links { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem .7rem; margin-top: .75rem; }
.links a { color: inherit; font-size: .89rem; font-weight: 700; padding: .55rem .05rem; }
.links .primary { padding-inline: .65rem; border-radius: .25rem; background: var(--button); color: var(--button-text); text-decoration: none; }
.links a:hover { text-decoration: underline; }
.links a:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
.flash {
  --button: #f4dcb2;
  --button-text: #241910;
  color: #f5e4c1;
  background: radial-gradient(ellipse at 72% 1%, #78542c, transparent 75%), #101728;
  border: 3px double #a77c48;
}
.flash img { width: 58%; height: auto; align-self: end; margin: .35rem .25rem -20%; }
.flash .copy { background: linear-gradient(transparent, #0e1422 36%); }
.pub {
  --button: #ff8a4c;
  --button-text: #17160f;
  color: #f9ead6;
  border: 1px solid #713e26;
  background: #321f16;
}
.pub-art {
  display: block;
  position: absolute;
  inset: 0;
  width: 100%;
  height: 78%;
  object-fit: cover;
  object-position: center 36%;
  image-rendering: pixelated;
}
.pub .copy {
  padding-top: 2rem;
  background: linear-gradient(transparent, #321f16 2.05rem);
}
.pub h3 {
  font-family: system-ui, sans-serif;
  font-weight: 750;
  letter-spacing: -.04em;
}
/* Anal Friends: a little pixel diner in red, white and yellow, to match the game. */
.bill {
  --button: #ffc72c;
  --button-text: #a8141b;
  color: #fff;
  border: 1px solid #a8141b;
  background: #d62128;
}
/* White wall with red pinstripes, a red booth with white piping, a formica table, a checkerboard floor. */
.diner {
  position: relative;
  flex: 1;
  min-height: 9rem;
  overflow: hidden;
  background:
    linear-gradient(#d62128 0 5px, #fff 5px 8px, #d62128 8px 10px, transparent 10px) top / 100% 10px no-repeat,
    #fff;
}
/* The booth back, sized to the friends sitting in it: red vinyl with one line of white piping. */
.friends-table::before {
  content: '';
  position: absolute;
  z-index: -1;
  left: -6%;
  right: -6%;
  top: -26%;
  bottom: 0;
  background:
    linear-gradient(transparent 0 14%, #fff 14% calc(14% + 3px), transparent 0),
    #d62128;
  border: 3px solid #a8141b;
  border-bottom: 0;
}
.diner::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 22px;
  background: conic-gradient(#d62128 25%, #fff 0 50%, #d62128 0 75%, #fff 0) 0 0 / 22px 22px;
  border-top: 3px solid #c9ced6;
}
.bill h3 {
  color: #ffc72c;
  font: 400 clamp(.9rem, 1.55vw, 1.35rem) / 1.4 'Press Start 2P', ui-monospace, monospace;
  text-shadow: 2px 2px #a8141b;
}
.bill .primary { border-radius: 0; box-shadow: 3px 3px #a8141b; }
.friends-table {
  position: absolute;
  z-index: 1;
  left: 50%;
  bottom: 25px;
  transform: translateX(-50%);
  display: flex;
  justify-content: center;
  gap: .12rem;
  width: min(80%, 17rem);
  padding: 0 .4rem;
  border-bottom: 9px solid #fff;
  box-shadow: 0 3px #8a9099;
}
.friends-table svg { display: block; width: 31%; height: auto; }
@media (max-width: 720px) {
  .practice-tips ul { grid-template-columns: 1fr; gap: .3rem; }
  .game-list { grid-template-columns: 1fr; }
  .game { min-height: 11rem; }
  .game .copy { padding-right: 35%; }
  .flash img { width: 36%; position: absolute; right: 0; bottom: 0; margin: 0; }
  .flash .copy { background: none; }
  .pub-art { left: auto; width: 56%; height: 100%; }
  .pub .copy {
    padding-top: 1rem;
    background: linear-gradient(90deg, #321f16 54%, transparent 85%);
  }
  .diner { position: absolute; top: 0; right: 0; bottom: 0; width: 42%; min-height: 0; }
  .friends-table { width: 84%; padding-inline: .15rem; }
  .bill .copy { padding-right: 45%; }
}
@media (max-width: 510px) {
  .masthead img { align-self: center; }
}
</style>
