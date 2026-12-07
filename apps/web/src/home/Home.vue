<script setup lang="ts">
import { CAST, londonDate, londonDateLabel } from '@day26/shared'
import PixelFriend from '../anal-friends/PixelFriend.vue'
import FlashWordmark from '../flash/FlashWordmark.vue'
import flashPortrait from '../flash/flash-portrait.webp'
import pondFrog from './pond-frog.webp'
import ToyboxMark from '../make/ToyboxMark.vue'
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

    <section class="practice-tips" aria-labelledby="practice-tips-title">
      <h2 id="practice-tips-title">Three ways to practise</h2>
      <ul>
        <li><strong>Start small.</strong> Do a few easy sums before you try to go faster.</li>
        <li><strong>Break numbers apart.</strong> Make 27 + 16 easier with 27 + 10 + 6.</li>
        <li><strong>Use real totals.</strong> Add a couple of prices or split a bill in your head, then check.</li>
      </ul>
    </section>

    <section aria-labelledby="games-title">
      <h2 id="games-title" class="games-title">Pick a game</h2>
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
            <h3>Pub game</h3>
            <p>Add up the drink orders before the queue fills.</p>
            <div class="links"><a :href="`${base}pub/`" class="primary">Play Pub game <span aria-hidden="true">↗</span></a></div>
          </div>
        </article>

        <article class="game bill">
          <div class="copy">
            <div class="friends-table" aria-hidden="true">
              <PixelFriend v-for="[name, look] in tableGuests" :key="name" :look="look" mood="happy" />
            </div>
            <h3>Anal Friends</h3>
            <p>Split the bill so every friend is happy.</p>
            <div class="links"><a :href="`${base}anal-friends/`" class="primary">Play Anal Friends <span aria-hidden="true">↗</span></a></div>
          </div>
        </article>
      </div>
    </section>

    <section class="maker-link" aria-labelledby="maker-title">
      <div>
        <h2 id="maker-title"><ToyboxMark /> Maths Toybox</h2>
        <p><strong>Made for 5-year-olds.</strong> Pick a hero, build a question, then play.</p>
      </div>
      <a :href="`${base}make/`">Make a game <span aria-hidden="true">↗</span></a>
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
.practice-tips { margin: clamp(1.35rem, 4vw, 2.7rem) 0; padding: 1.05rem 0; border-block: 1px solid #c9cbbb; }
.practice-tips h2, .games-title { margin: 0 0 .65rem; font: 400 clamp(1.4rem, 3vw, 2rem) Georgia, serif; }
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
.bill {
  --button: #ffc845;
  --button-text: #2a1408;
  color: #fdf1dc;
  border: 1px solid #3c1418;
  background: repeating-linear-gradient(90deg, #ffffff07 0 22px, transparent 22px 44px), #4a1a1f;
}
.bill h3 {
  color: #ffc845;
  font: 400 clamp(.9rem, 1.55vw, 1.35rem) / 1.4 'Press Start 2P', ui-monospace, monospace;
  text-shadow: 2px 2px #1a1210;
}
.bill .primary { border-radius: 0; box-shadow: 3px 3px #1a1210; }
.friends-table {
  display: flex;
  justify-content: center;
  gap: .12rem;
  width: min(100%, 12rem);
  margin: 0 auto 1.1rem;
  padding: .15rem .4rem 0;
  border-bottom: 8px solid #9a6234;
  box-shadow: 0 4px #6f4122;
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
  .friends-table { position: absolute; top: 1rem; right: .6rem; width: 32%; padding-inline: .15rem; }
}
 .maker-link {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: .65rem 1.25rem;
  margin-top: 1.5rem;
  padding: 1rem 1.25rem;
  border: 1px solid #ccbedb;
  border-radius: .65rem;
  background: #eee6f6;
  color: #2f2240;
}
.maker-link h2 { display: flex; align-items: center; gap: .35em; margin: 0; font-size: 1.45rem; font-weight: 800; letter-spacing: -.04em; }
.maker-link p { margin: .2rem 0; }
.maker-link a {
  display: inline-block;
  padding: .55rem .85rem;
  border-radius: .3rem;
  background: #54328c;
  color: white;
  font-weight: 700;
  text-decoration: none;
}
.maker-link a:hover { text-decoration: underline; }
</style>
