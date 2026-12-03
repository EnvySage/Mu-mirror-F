<script setup>
import { useUIStore } from '@/stores/ui'

const ui = useUIStore()
</script>

<template>
  <button v-if="ui.isMobile" type="button" class="p3-button secondary mobile-summary-button"
    title="每日总结" aria-label="每日总结" aria-haspopup="dialog" @click="ui.openSummarySheet()">
    <svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round"
      stroke-linejoin="round" aria-hidden="true">
      <path d="M14 3H6a2 2 0 0 0-2 2v15h16V9ZM14 3v6h6M8 13h8M8 17h5" />
    </svg>
  </button>
</template>

<style scoped>
.p3-button.mobile-summary-button { flex: none; width: 44px; padding: 0; background: #112c58; color: #f2f8ff; border-color: #8db4d0; }
.p3-button.mobile-summary-button:hover { background: #183b69; }
@media (max-width: 360px) {
  .p3-button.mobile-summary-button { width: 40px; min-height: 40px; }
}
</style>
