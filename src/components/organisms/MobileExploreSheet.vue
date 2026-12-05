<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUIStore } from '@/stores/ui'
import { useGlossaryStore } from '@/stores/glossary'
import { gsap, prefersReducedMotion } from '@/motion/core'

const props = defineProps({ open: Boolean })
const emit = defineEmits(['close'])
const dialog = ref(null), route = useRoute(), router = useRouter()
const ui = useUIStore(), glossary = useGlossaryStore()
let tween
const featured = [
  { page: 'tarot', label: '塔罗牌', back: '/art/explore/tarot-back.webp', front: '/art/explore/tarot-fool.webp' },
  { page: 'gallery', label: '展览馆', back: '/art/explore/medal-mirror.webp', front: '/art/explore/medal-record.webp' },
]
const destinations = [
  { page: 'ledger', label: '记账与愿望', icon: 'M5 3h14v18l-3-2-4 2-4-2-3 2zM8 8h8M8 12h8M8 16h5' },
  { page: 'ledger', query: { compose: '1' }, label: '记一笔', icon: 'M5 3h14v18l-3-2-4 2-4-2-3 2zM8 11h8m-4-4v8' },
  { page: 'vault', label: '记忆资产', icon: 'M3 4h18v5H3ZM5 9v11h14V9M9 13h6' },
  { action: 'summary', label: '每日总结', icon: 'M14 3H6v18h14V9ZM14 3v6h6M8 13h8M8 17h5' },
  { page: 'settings', label: '设置', icon: 'M4 7h6M14 7h6M4 17h10M18 17h2M10 5h4v4h-4ZM14 15h4v4h-4Z' },
  { page: 'models', label: '模型中心', icon: 'M12 3v2m0 14v2M4.9 6.5l1.4 1.4m11.4 8.2 1.4 1.4M3 12h2m14 0h2M6.3 17.5l1.4-1.4m8.6-8.2 1.4-1.4M12 8.2a3.8 3.8 0 1 1 0 7.6 3.8 3.8 0 0 1 0-7.6Z' },
]
watch(() => props.open, async open => {
  await nextTick()
  if (!dialog.value || open !== props.open) return
  tween?.kill()
  if (open) {
    if (!dialog.value.open) dialog.value.showModal()
    if (!prefersReducedMotion()) tween = gsap.fromTo(dialog.value, { y: 45, opacity: 0 }, { y: 0, opacity: 1, duration: .3, ease: 'power3.out' })
    else gsap.set(dialog.value, { y: 0, opacity: 1 })
  } else if (dialog.value.open) {
    if (prefersReducedMotion()) dialog.value.close()
    else tween = gsap.to(dialog.value, { y: 30, opacity: 0, duration: .2, ease: 'power2.in', onComplete: () => dialog.value?.close() })
  }
})
function close() { emit('close') }
function backdrop(event) {
  if (event.target !== dialog.value) return
  const r = dialog.value.getBoundingClientRect()
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) close()
}
function trapTab(event) {
  const items = [...dialog.value.querySelectorAll('button:not(:disabled), input[type="range"]:not(:disabled)')]
    .filter(item => item.getClientRects().length && !item.closest('[inert]'))
  const first = items[0], last = items.at(-1)
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
}
function choose(item) {
  if (item.page) {
    if (!ui.confirmNavigationDrafts()) return
    const target = { name: item.page, query: item.query }
    ui.approveNavigation(router.resolve(target).fullPath)
    ui.switchPage(item.page, true)
    close()
    router.push(target)
  } else {
    // Close the native top-layer dialog before handing focus to the summary overlay.
    tween?.kill(); dialog.value?.close(); close()
    ui.openSummarySheet()
  }
}
onBeforeUnmount(() => { tween?.kill(); dialog.value?.close() })
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" id="mobile-explore" class="mobile-explore" aria-labelledby="explore-title" @cancel.prevent="close" @close="close" @click="backdrop" @keydown.tab="trapTab">
      <header class="explore-heading"><h2 id="explore-title">探索</h2><button class="explore-close" aria-label="关闭探索" autofocus @click="close">×</button></header>
      <nav class="explore-destinations" aria-label="探索功能">
        <div class="explore-features">
          <button v-for="item in featured" :key="item.page" type="button" class="explore-feature"
            :class="`explore-feature-${item.page}`" :aria-current="route.name === item.page ? 'page' : undefined" @click="choose(item)">
            <span class="explore-feature-art" aria-hidden="true">
              <img :src="item.back" class="explore-feature-back" alt="" />
              <img :src="item.front" class="explore-feature-front" alt="" />
            </span>
            <span class="explore-feature-title">{{ item.label }}</span>
            <span class="explore-feature-arrow" aria-hidden="true">↗</span>
          </button>
        </div>
        <button type="button" class="explore-dialogue"
          :aria-current="route.name === 'chat' ? 'page' : undefined"
          @click="choose({ page: 'chat', label: '对话' })">
          <span class="explore-dialogue-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M20 15a2 2 0 0 1-2 2H8l-4 3V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2ZM8 9h8M8 13h5" /></svg>
          </span>
          <span class="explore-dialogue-copy">
            <strong>对话 <em aria-hidden="true">DIALOGUE</em></strong>
            <small>和镜子聊聊此刻的近况与困惑</small>
          </span>
          <span class="explore-dialogue-cta" aria-hidden="true">聊聊 ↗</span>
        </button>
        <button v-for="item in destinations" :key="item.label" type="button" class="explore-destination"
          :aria-current="!item.query && route.name === item.page ? 'page' : undefined" @click="choose(item)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path :d="item.icon" /></svg>
          <span>{{ item.label }}</span>
          <span v-if="item.page === 'settings' && glossary.pendingCount" class="explore-pending-dot" :aria-label="`${glossary.pendingCount} 个待确认词条`" />
        </button>
      </nav>
      <div v-if="$slots.music" class="explore-music"><slot name="music" /></div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.mobile-explore {
  position: fixed;
  inset: auto 0 0;
  width: min(calc(100% - 32px), 490px);
  max-width: none;
  max-height: 50dvh;
  margin: auto auto 0;
  padding: 8px 14px max(8px, env(safe-area-inset-bottom));
  overflow: hidden;
  background: linear-gradient(145deg, #164e7d, #0b254c 82%);
  color: #e9f4f5;
  border: 1px solid #94c3cd52;
  border-bottom: 0;
  border-radius: 3px 23px 0 0;
  box-shadow: 0 -14px 46px #0005;
}
.mobile-explore[open] { display: flex; flex-direction: column; }
.mobile-explore::backdrop { background: #01091884; backdrop-filter: blur(2px); }
.explore-heading { display: flex; flex: none; align-items: center; justify-content: space-between; padding-left: 3px; margin-bottom: 6px; }
.explore-heading h2 { font-size: 23px; font-weight: 900; line-height: 1.2; transform: rotate(-4deg); }
.explore-close { width: 40px; height: 40px; font-size: 25px; color: #bdd6df; }
.explore-destinations {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px;
  min-height: 0; overflow-y: auto; overscroll-behavior: contain;
}
.explore-features { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-bottom: 3px; }
.explore-feature {
  position: relative; min-width: 0; height: 112px; overflow: hidden; isolation: isolate;
  color: #f3faff; text-align: left; border: 1px solid #73b8e48a; border-radius: 3px 10px 3px 3px;
  background: #0a2b67;
}
.explore-feature-gallery { background: #173857; border-color: #c8ab72a8; }
.explore-feature::before {
  content: ''; position: absolute; inset: 0; z-index: -1;
  background: repeating-linear-gradient(135deg, #5794e827 0 1px, transparent 1px 13px), linear-gradient(132deg, transparent 33%, #2079c94f 33% 70%, transparent 70%);
}
.explore-feature-gallery::before {
  background: repeating-linear-gradient(135deg, #ffd29318 0 1px, transparent 1px 13px), linear-gradient(132deg, transparent 33%, #ad805146 33% 70%, transparent 70%);
}
.explore-feature-art { position: absolute; inset: 0; pointer-events: none; }
.explore-feature-art img { position: absolute; display: block; height: auto; transform: var(--art-rest); }
.explore-feature-tarot .explore-feature-back {
  --art-rest: rotate(-18deg); --art-hover: translate(-7px, -4px) rotate(-26deg);
  width: 45%; max-width: 76px; top: 14%; right: 28%; filter: drop-shadow(2px 4px 3px #07122a);
}
.explore-feature-tarot .explore-feature-front {
  --art-rest: rotate(12deg); --art-hover: translate(4px, -5px) rotate(17deg);
  width: 44%; max-width: 78px; top: 6%; right: 11%; filter: drop-shadow(2px 4px 3px #07122a);
}
.explore-feature-gallery .explore-feature-back {
  --art-rest: rotate(-14deg); --art-hover: translate(-8px, -3px) rotate(-21deg);
  width: 44%; max-width: 86px; top: 14%; right: 35%; filter: drop-shadow(1px 3px 4px #07122a);
}
.explore-feature-gallery .explore-feature-front {
  --art-rest: rotate(8deg); --art-hover: translate(4px, -6px) rotate(14deg);
  width: 54%; max-width: 106px; top: 10%; right: 9%; filter: drop-shadow(1px 4px 4px #07122a);
}
.explore-feature-title {
  position: absolute; left: 8px; bottom: 8px; max-width: calc(100% - 36px); padding: 2px 7px;
  transform: skewX(-7deg); color: #102648; background: #8eeaff;
  box-shadow: 2px 2px 0 #234ed1; white-space: nowrap; font-size: 16px; font-weight: 900;
}
.explore-feature-gallery .explore-feature-title { background: #f0d18e; box-shadow: 2px 2px 0 #a76847; }
.explore-feature-arrow { position: absolute; bottom: 7px; right: 9px; font-size: 16px; text-shadow: 1px 2px 3px #041425; }
.explore-feature[aria-current='page'] { border-color: #86f3ff; }
.explore-feature:focus-visible { outline: 2px solid var(--cyan); outline-offset: -2px; }
.explore-dialogue {
  grid-column: 1 / -1; position: relative; overflow: hidden; isolation: isolate;
  display: flex; align-items: center; gap: 10px;
  min-width: 0; min-height: 46px; padding: 6px 11px; text-align: left;
  color: #f3faff; border: 1px solid #67eaff96; border-radius: 3px 12px 3px 8px;
  background: linear-gradient(112deg, #0b2d6d 0%, #124a9c 55%, #0c3576 100%);
  box-shadow: 0 7px 16px -8px #020b22, 3px 3px 0 #ee246a, inset 0 1px 0 #aaf8ff5c;
}
.explore-dialogue::before {
  content: ''; position: absolute; inset: 0; z-index: -1;
  background: repeating-linear-gradient(128deg, #74f1ff14 0 1px, transparent 1px 11px);
}
.explore-dialogue:hover, .explore-dialogue[aria-current='page'] {
  border-color: #a6f7ff;
  background: linear-gradient(112deg, #103a88 0%, #185dbb 56%, #0f428f 100%);
}
.explore-dialogue:focus-visible { outline: 2px solid var(--cyan); outline-offset: -2px; }
.explore-dialogue-icon {
  flex: none; width: 32px; height: 32px; display: grid; place-items: center;
  border-radius: 4px 8px 4px 4px; border: 1px solid #6eeeff7a;
  background: #50edfa24; color: #8ff5ff; transform: skewX(-7deg);
}
.explore-dialogue-icon svg { width: 18px; height: 18px; transform: skewX(7deg); }
.explore-dialogue-copy {
  flex: 1; min-width: 0; display: grid; gap: 2px;
}
.explore-dialogue-copy strong {
  display: flex; align-items: center; gap: 7px; font-size: 14px; font-weight: 900; line-height: 1.2;
}
.explore-dialogue-copy strong em {
  padding: 1px 5px; font: italic 800 9px/1.2 var(--font-display); letter-spacing: .08em;
  color: #092147; background: #e3ff5b; transform: skewX(-7deg);
}
.explore-dialogue-copy small {
  color: #bce0f5; font-size: 11px; line-height: 1.25;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.explore-dialogue-cta {
  flex: none; padding: 3px 8px; transform: skewX(-7deg);
  background: #8eeaff; color: #092147; box-shadow: 2px 2px 0 #234ed1;
  font-size: 11px; font-weight: 900; line-height: 1.3;
}
.explore-destination {
  display: grid; place-items: center; align-content: center; gap: 5px;
  min-width: 0; min-height: 46px; padding: 4px 2px; position: relative;
  color: #dfedf5; font-size: 11px; line-height: 1.2; text-align: center;
  border: 1px solid #9ec2e028; border-radius: 2px 7px 2px 2px;
  background: linear-gradient(132deg, #88c2e121 0 89%, #10284d30 89%);
}
.explore-destination:hover, .explore-destination[aria-current='page'] { border-color: #80e8f288; background: #72effb24; }
.explore-destination:focus-visible, .explore-close:focus-visible { outline: 2px solid var(--cyan); outline-offset: -2px; }
.explore-destination > span:first-of-type { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.explore-destination svg { width: 20px; height: 20px; color: #aee7f4; }
.explore-pending-dot {
  position: absolute; top: 6px; right: 7px; width: 8px; height: 8px;
  border-radius: 50%; background: #ff2e63;
  box-shadow: 0 0 0 2px #0d264f, 0 0 8px #ff2e63c4;
}
.explore-music {
  --music-list-limit: clamp(38px, calc(50dvh - 162px), 152px);
  flex: none; margin-top: 6px;
}
@media (prefers-reduced-motion: no-preference) {
  .explore-feature-art img { transition: transform .36s var(--motion-enter); }
  .explore-feature:focus-visible .explore-feature-art img { transform: var(--art-hover); }
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .explore-feature:hover .explore-feature-art img { transform: var(--art-hover); }
}
@media (max-width: 359px) { .explore-feature-title { font-size: 14px; } }
@media (max-height: 600px) {
  .mobile-explore { padding-block: 6px max(6px, env(safe-area-inset-bottom)); }
  .explore-close { height: 36px; }
  .explore-feature { height: 88px; }
  .explore-dialogue { min-height: 46px; padding: 6px 10px; }
  .explore-destination { min-height: 44px; padding-block: 3px; }
  .explore-heading h2 { font-size: 21px; }
}
@media (max-height: 460px) and (min-width: 480px) {
  .explore-music { --music-list-limit: clamp(58px, calc(50dvh - 130px), 100px); }
}
</style>
