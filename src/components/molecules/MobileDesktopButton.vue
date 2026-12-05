<script setup>
import { useUIStore } from '@/stores/ui'
import { usePresentationMode } from '@/composables/usePresentationMode'

const ui = useUIStore()
const presentation = usePresentationMode()
</script>

<template>
  <button
    v-if="ui.isMobile"
    type="button"
    class="p3-button secondary mobile-desktop-button"
    title="切换到桌面布局"
    aria-label="切换到桌面布局"
    @click="presentation.toggleMode()"
  >
    <svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M3 4h18v12H3zM8 20h8m-4-4v4" />
    </svg>
  </button>
</template>

<style scoped>
.p3-button.mobile-desktop-button {
  flex: none;
  width: 44px;
  padding: 0;
  background: #112c58;
  color: #bdf8ff;
  border-color: #6fd3ec80;
}
.p3-button.mobile-desktop-button:hover {
  background: #183b69;
  color: #ffffff;
}
@media (max-width: 360px) {
  .p3-button.mobile-desktop-button {
    width: 40px;
    min-height: 40px;
  }
}
</style>
