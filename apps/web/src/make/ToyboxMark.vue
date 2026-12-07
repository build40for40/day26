<template>
  <span class="toybox-mark" aria-hidden="true"><i></i><i></i><i></i></span>
</template>

<style scoped>
.toybox-mark {
  position: relative;
  display: inline-grid;
  flex: 0 0 auto;
  width: 1.15em;
  height: 1.05em;
  grid-template-columns: repeat(2, 1fr);
  grid-template-rows: repeat(2, 1fr);
  gap: .045em;
  transform: rotate(-7deg);
}
.toybox-mark i {
  display: block;
  border: .045em solid #32214b;
  border-bottom-width: .09em;
  border-radius: .12em;
}
.toybox-mark i:nth-child(1) { grid-column: 2; background-color: #ffd371; }
.toybox-mark i:nth-child(2) { grid-column: 1; background-color: #a88ae4; }
.toybox-mark i:nth-child(3) { grid-column: 2; background-color: #a8d8a4; }
</style>
