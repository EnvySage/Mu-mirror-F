<script setup>
import { useUIStore } from '@/stores/ui'
import MobileSummaryButton from './MobileSummaryButton.vue'
import MobileDesktopButton from './MobileDesktopButton.vue'

defineProps({ title: String, english: String, description: String })
const ui = useUIStore()
</script>
<template>
  <header class="masthead" :class="{ 'masthead--mobile': ui.isMobile }">
    <div class="masthead-titles"><span class="masthead-en" aria-hidden="true">{{ english }}</span><div class="masthead-copy"><h1>{{ title }}</h1><p v-if="description">{{ description }}</p></div></div>
    <div v-if="$slots.default || ui.isMobile" class="masthead-actions"><slot /><MobileSummaryButton /><MobileDesktopButton /></div>
  </header>
</template>
<style scoped>
.masthead { display: flex; justify-content: space-between; align-items: center; gap: 20px; padding: 24px 0 22px; color: white; }
.masthead-titles { display: flex; align-items: center; gap: 22px; min-width: 0; }
.masthead-en { font: italic 900 clamp(40px, 4.6vw, 76px)/.9 var(--font-display); letter-spacing: -.025em; white-space: nowrap; }
.masthead-copy { padding-left: 20px; border-left: 2px solid var(--cyan); }
h1 { font-size: 17px; font-weight: 800; white-space: nowrap; }
p { margin-top: 3px; font-size: 11px; color: var(--on-dark); }
.masthead-actions { display: flex; align-items: center; gap: 12px; flex-shrink: 0; }
.masthead--mobile { flex-wrap: wrap; gap: 10px 16px; }
.masthead--mobile .masthead-actions { margin-inline-start: auto; max-width: 100%; flex-wrap: wrap; gap: 8px; }
@media (max-width: 1100px) { .masthead-copy { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; padding:0; border:0; } }
@media (max-width: 599px) { .masthead { padding: 22px 0 18px; gap: 10px; flex-wrap: wrap; } .masthead-en { font-size: 36px; } .masthead-actions { gap: 8px; } }
</style>
