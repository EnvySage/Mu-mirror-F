<script setup>
import { computed, ref } from 'vue'
import { useNavIndicatorMotion } from '@/motion/useNavIndicatorMotion'
import { useRouter, useRoute } from 'vue-router'
import { useUIStore } from '@/stores/ui'
import { useGlossaryStore } from '@/stores/glossary'

const props = defineProps({ exploreOpen: Boolean, captureOpen: Boolean })
const emit = defineEmits(['explore', 'create'])
const glossary = useGlossaryStore()

const router = useRouter()
const route = useRoute()
const ui = useUIStore()

const NAV = [
  { page: 'records', label: '记录', slot: 0, icon: 'M5 6h14M5 12h14M5 18h9' },
  { page: 'calendar', label: '日历', slot: 1, icon: 'M8 3v4M16 3v4M4 10h16M5 5h14v15H5Z' },
  { slot: 2 },
  { page: 'mirror', label: '镜子', slot: 3, icon: 'M16.5 16.5 20 20M7.5 16.5 4 20M9 21h6M12 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM12 7v4l2 2' },
  { action: 'explore', label: '探索', slot: 4, icon: 'm12 2 3.2 6.8L22 12l-6.8 3.2L12 22l-3.2-6.8L2 12l6.8-3.2ZM12 9v6M9 12h6' },
]
const exploreActive = computed(() => props.exploreOpen || ['tarot', 'gallery', 'chat', 'ledger', 'vault', 'settings', 'models'].includes(route.name))
const activeSlot = computed(() => exploreActive.value ? 4 : NAV.find(item => item.page === route.name)?.slot ?? -1)
const navEl = ref(null), selectionEl = ref(null)
useNavIndicatorMotion(navEl, selectionEl, activeSlot, '.nav-item.active .nav-icon', { skewX: -10 })

function handleNav(item) {
  if (!ui.confirmNavigationDrafts()) return
  ui.approveNavigation(router.resolve({ name: item.page }).fullPath)
  if (item.page === 'records') ui.sidebarSelectedDate = null
  ui.switchPage(item.page, true)
  router.push({ name: item.page })
}
</script>

<template>
  <nav class="bottom-nav" aria-label="主导航">
    <div ref="navEl" class="nav-items">
      <span ref="selectionEl" class="nav-selection" aria-hidden="true" />
      <template v-for="item in NAV" :key="item.slot">
        <button
          v-if="item.page || item.action"
          :class="['nav-item', { active: activeSlot === item.slot }]"
          :style="{ gridColumn: item.slot + 1 }"
          :aria-current="route.name === item.page ? 'page' : undefined"
          :aria-expanded="item.action ? exploreOpen : undefined"
          :aria-haspopup="item.action ? 'dialog' : undefined"
          :aria-controls="item.action ? 'mobile-explore' : undefined"
          @click="item.action ? emit('explore') : handleNav(item)"
        >
          <span class="nav-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path :d="item.icon" /></svg>
            <i v-if="item.action && glossary.pendingCount" class="explore-badge" aria-label="设置中有待处理项" />
          </span>
          <span class="nav-label">{{ item.label }}</span>
        </button>
        <button v-else type="button" class="nav-create" aria-label="新建记录或账目" aria-haspopup="dialog"
          aria-controls="mobile-capture-picker" :aria-expanded="captureOpen" @click="emit('create')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          <span>新建</span>
        </button>
      </template>
    </div>
  </nav>
</template>

<style scoped>
.bottom-nav {
  position: fixed; bottom: 0; left: 50%; z-index: 20;
  width: min(100%, 720px); height: calc(var(--nav-height) + var(--safe-bottom));
  transform: translateX(-50%);
  padding: 8px 12px calc(8px + var(--safe-bottom));
  background: #061447eb; border-top: 1px solid #70c7ed59; backdrop-filter: blur(14px);
  box-shadow: 0 -10px 30px -10px #010924bf;
  color: #a9c5f4;
}
.nav-items { position: relative; width: 100%; height: 100%; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); align-items: start; }
.nav-selection {
  position: absolute; top: 0; left: 0;
  width: 44px; height: 30px; opacity: 0; border-radius: 10px 4px 10px 4px;
  background: var(--cyan); box-shadow: 0 8px 18px -6px #50edfa80; pointer-events: none;
}
.nav-item {
  position: relative; grid-row: 1; min-width: 0; min-height: 54px;
  display: flex; flex-direction: column; align-items: center; gap: 4px;
  padding: 2px 0 0; color: #a9c5f4;
  transition: color .18s ease, transform .18s ease;
}
.nav-icon { width: 44px; height: 30px; display: grid; place-items: center; }
.explore-badge{position:absolute;top:1px;right:calc(50% - 18px);width:7px;height:7px;background:#ff2e63;border-radius:50%;box-shadow:0 0 0 2px #07194b,0 0 8px #ff2e63b8}
.nav-icon svg { width: 21px; height: 21px; }
.nav-label { font-size: 11px; line-height: 16px; }
.nav-item.active { color: #f8fbff; }
.nav-item.active .nav-icon { color: #06123f; }
.nav-item.active .nav-label { font-weight: 700; }
.nav-item:focus-visible { outline-color: var(--cyan); outline-offset: -2px; }
.nav-create {
  position: relative; grid-column: 3; grid-row: 1; justify-self: center;
  width: 56px; height: 56px; margin-top: -1px;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px;
  background: linear-gradient(145deg, #6af6ff, #3bdbe9); color: #06123f;
  border-radius: 14px 5px 14px 5px;
  box-shadow: 0 10px 22px -6px #50edfa80, inset 0 1px 0 #ffffffa6;
  transition: background .18s ease, transform .18s ease, box-shadow .18s ease;
}
.nav-create svg { width: 23px; height: 23px; }
.nav-create span { font-size: 10px; line-height: 15px; font-weight: 800; white-space: nowrap; }
.nav-create:focus-visible { outline: none; background: white; }
@media (hover: hover) { .nav-item:hover { color: white; } .nav-create:hover { background: white; } }
@media (min-width: 900px) { .bottom-nav { display: none; } }
@media (prefers-reduced-motion: reduce) { .nav-selection, .nav-item, .nav-create { transition: none; } }
</style>
