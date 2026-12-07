<script setup lang="ts">
import { computed } from 'vue'
import type { Design } from './design'
import atlas from './hero-outfits.webp'

const props = defineProps<{ world: Design['world']; hero: Design['hero'] }>()
const columns = { robot: '0%', frog: '50%', dragon: '100%' }
const rows = { space: '0%', jungle: '50%', sea: '100%' }

const sprite = computed(() => ({
  backgroundImage: `url("${atlas}")`,
  backgroundPosition: `${columns[props.hero]} ${rows[props.world]}`,
}))
</script>

<template>
  <span class="hero-outfit" :style="sprite" aria-hidden="true"></span>
</template>

<style scoped>
.hero-outfit {
  display: block;
  width: clamp(2.65rem, 12vw, 3.65rem);
  aspect-ratio: 1;
  background-size: 300% 300%;
  background-repeat: no-repeat;
}
</style>
