<template>
  <span class="wordmark">
    <span class="seal" aria-hidden="true">F</span>
    <span class="name">Flash</span>
  </span>
</template>

<style scoped>
.wordmark {
  display: inline-flex;
  align-items: center;
  gap: .2em;
  color: #f1cd8b;
  font-family: Georgia, 'Times New Roman', serif;
  font-weight: 400;
  font-style: italic;
  line-height: .95;
  white-space: nowrap;
}
.seal {
  display: grid;
  width: .85em;
  height: .85em;
  place-items: center;
  border: 1px solid #af814a;
  outline: 1px solid #4c3521;
  outline-offset: 3px;
  border-radius: 50%;
  background: radial-gradient(ellipse at 35% 20%, #b88b4c, #775027 70%);
  box-shadow: inset 0 0 0 2px #251b1b88;
  color: #ffedc5;
  font-size: .62em;
}
.name {
  padding-inline-end: .1em;
  text-transform: uppercase;
  letter-spacing: -.055em;
}
</style>
