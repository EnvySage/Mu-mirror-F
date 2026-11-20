<script setup>
import { ref } from 'vue'

defineProps({ src: String })
const failed = ref('')
</script>

<template>
  <span class="music-artwork" aria-hidden="true">
    <img v-if="src && src !== failed" :src="src" alt="" @error="failed = src">
  </span>
</template>

<style scoped>
/* A sunset cut from paper and a fan of etched waves double as the untagged record label. */
.music-artwork {
  position: relative; display: inline-block; overflow: hidden; isolation: isolate;
  aspect-ratio: 1; background:
    radial-gradient(circle at 68% 31%, #ffbb91 0 14%, transparent 15%),
    linear-gradient(155deg, #132656 10%, #39589b 47%, #84d4e5 48% 59%, #143663 60%);
}
.music-artwork::before {
  content: ''; position: absolute; inset: 48% -10% -20%; transform: rotate(-17deg);
  background: repeating-radial-gradient(ellipse at 0% 105%, #132751 0 8%, #62c2d4 9% 11%, #234476 12% 18%);
}
.music-artwork img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
</style>
