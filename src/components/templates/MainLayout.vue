<script setup>
import { computed, provide, ref, shallowRef, onBeforeUnmount, onMounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useUIStore } from '@/stores/ui'
import { useAuthStore } from '@/stores/auth'
import { useRecordsStore } from '@/stores/records'
import { useSettingsStore } from '@/stores/settings'
import { useGlossaryStore } from '@/stores/glossary'
import { useStatsStore } from '@/stores/stats'
import { useTodoPolling } from '@/composables/useTodoPolling'
import { IS_DEMO_PREVIEW } from '@/preview/mode'
import AppSidebar from '@/components/organisms/AppSidebar.vue'
import BottomNav from '@/components/organisms/BottomNav.vue'
import MobileExploreSheet from '@/components/organisms/MobileExploreSheet.vue'
import MobileCapturePicker from '@/components/ledger/MobileCapturePicker.vue'
import PersonaBackdrop from '@/components/atoms/PersonaBackdrop.vue'
import WriteModal from '@/components/organisms/WriteModal.vue'
import SummarySheet from '@/components/organisms/SummarySheet.vue'
import DetailPanel from '@/components/organisms/DetailPanel.vue'
import RecordReviewWorkspace from '@/components/organisms/RecordReviewWorkspace.vue'
import { useRecordWorkflows } from '@/composables/useRecordWorkflows'
import ToastContainer from '@/components/organisms/ToastContainer.vue'
import AchievementNotifications from '@/components/organisms/AchievementNotifications.vue'
import BackToTop from '@/components/molecules/BackToTop.vue'
import { useRouteMotion } from '@/motion/useRouteMotion'
import { cancelMirrorShatter } from '@/composables/useMirrorShatter'
import { usePresentationMode } from '@/composables/usePresentationMode'
import PresentationLayout from '@/components/templates/PresentationLayout.vue'
import DesktopLayout from '@/components/templates/DesktopLayout.vue'
import DesktopPet from '@/components/pet/DesktopPet.vue'
import { useDesktopPetGate } from '@/composables/useDesktopPetGate'
import MusicWidget from '@/components/molecules/MusicWidget.vue'
import { musicPlayerKey, useMusicPlayer } from '@/composables/useMusicPlayer'
import { installUiSfxDelegate, playUiSfx } from '@/utils/uiSfx'

const router = useRouter()
const route = useRoute()
const ui = useUIStore()
const auth = useAuthStore()
const recordsStore = useRecordsStore()
const settingsStore = useSettingsStore()
const glossary = useGlossaryStore()
const statsStore = useStatsStore()
const presentation = usePresentationMode()
const desktopPetAllowed = useDesktopPetGate()
const music = useMusicPlayer({ account: () => auth.user?.id, preview: IS_DEMO_PREVIEW })
provide(musicPlayerKey, music)
const mobileExploreOpen = ref(false)
const mobileCaptureOpen = ref(false)
const topScrollTarget = shallowRef(null)
function onPageScroll(event) {
  const target = event.target
  if (route.name === 'chat' || renderedPage.value !== route.name || !(target instanceof HTMLElement)) return
  // Track only the page itself, never a sidebar, picker, dialog or chat history.
  if (target.matches('.presentation-layout > .page > .page-content')) topScrollTarget.value = target
}
const mobileChat = computed(() => presentation.mode.value === 'mobile' && route.name === 'chat')
const chatViewportHeight = ref(null)
const chatViewportTop = ref(0)
function updateChatViewport() {
  chatViewportHeight.value = window.visualViewport?.height || window.innerHeight
  chatViewportTop.value = window.visualViewport?.offsetTop || 0
}
let cleanupUiSfx = null
let mobileMediaQuery = null
let viewportResizeObserver = null
onMounted(() => {
  updateChatViewport()
  presentation.updateWidth()
  cleanupUiSfx = installUiSfxDelegate(document.body)
  mobileMediaQuery = window.matchMedia?.('(max-width: 899px)') || null
  mobileMediaQuery?.addEventListener?.('change', presentation.updateWidth)
  if (typeof ResizeObserver !== 'undefined') {
    viewportResizeObserver = new ResizeObserver(presentation.updateWidth)
    viewportResizeObserver.observe(document.documentElement)
  }
  window.visualViewport?.addEventListener('resize', updateChatViewport)
  window.visualViewport?.addEventListener('scroll', updateChatViewport)
  window.addEventListener('resize', updateChatViewport)
  window.addEventListener('resize', presentation.updateWidth)
})
onBeforeUnmount(() => {
  cleanupUiSfx?.()
  mobileMediaQuery?.removeEventListener?.('change', presentation.updateWidth)
  viewportResizeObserver?.disconnect()
  window.visualViewport?.removeEventListener('resize', updateChatViewport)
  window.visualViewport?.removeEventListener('scroll', updateChatViewport)
  window.removeEventListener('resize', updateChatViewport)
  window.removeEventListener('resize', presentation.updateWidth)
})
watch(
  () => [ui.showWriteModal, ui.showSummarySheet, ui.showDetail, Boolean(ui.reviewProposalId), mobileExploreOpen.value, mobileCaptureOpen.value],
  (next, prev) => {
    if (!prev) return
    const opened = next.some((v, i) => v && !prev[i])
    const closed = !opened && prev.some((v, i) => v && !next[i])
    if (opened) playUiSfx('open')
    else if (closed) playUiSfx('close')
  },
)
useRecordWorkflows()
watch([() => route.fullPath, () => presentation.mode.value], () => {
  mobileExploreOpen.value = false
  mobileCaptureOpen.value = false
  topScrollTarget.value = null
})
function openLedgerCapture() {
  router.push({ name: 'ledger', query: { compose: '1' } })
}
const pageComponent = shallowRef(null)
const renderedPage = ref(route.name)
watch(pageComponent, () => { topScrollTarget.value = null })
const renderedDate = ref(route.params.date)
const renderedCurtain = ref('')
let pageGeneration = 0
const routeWipe = ref(null)
const { hooks: routeMotion, waitForIdle } = useRouteMotion(routeWipe)
// The router resolves the view before committing the route. Wait for the
// current reveal so rapid navigation hands off directly to the latest view.
watch(() => route.name, async name => {
  const generation = ++pageGeneration
  const view = route.matched.at(-1)?.components?.default
  if (!route.meta.requiresAuth || !view) return
  await waitForIdle()
  if (generation !== pageGeneration) return
  renderedPage.value = name
  renderedDate.value = route.params.date
  renderedCurtain.value = route.meta.curtain
  pageComponent.value = view
}, { immediate: true })
watch(() => route.params.date, date => { if (renderedPage.value === 'records') renderedDate.value = date })
onBeforeUnmount(() => { pageGeneration += 1 })

const removeDraftGuard = router.beforeEach((to, from) => {
  if (to.fullPath !== from.fullPath && !ui.consumeNavigationApproval(to.fullPath) && !ui.confirmNavigationDrafts()) return false
  return true
})

onBeforeUnmount(removeDraftGuard)

/**
 * 待办建议轮询（15s，全局）
 * 建议/待办登记在确认入库后才落库，时机不可观测，不用猜时机。
 * 条数变化说明后端有新增，顺带强制刷 stats —— 侧栏待办列表读 stats.todo.open_items，
 * 而 stats 有 30s 缓存，不强制就会停在旧数据上。
 */
useTodoPolling({
  onChange: () => statsStore.fetchStats(30, true),
})

onMounted(() => {
  settingsStore.fetchSettings()
  // 有记录数据才拉取（各 view 也会自行拉取，这里做导航条计数兜底）
  if (recordsStore.records.length === 0) recordsStore.fetchRecords()
  // 词典三组：设置/探索角标数据源（失败静默不打断导航）
  glossary.fetch()
})

/**
 * 路由变化统一收起记录详情。
 *
 * DetailPanel 是 fixed 全屏层（z-index 30），盖在 RouterView 之上。侧栏/底栏点导航走
 * ui.switchPage 已会复位，但浏览器前进后退、页内 router.push 等路径没经过它——那些情况下
 * 详情层会继续压在新页面上。这里兜底：只要路由变了就收。
 */
watch(() => route.name, () => {
  cancelMirrorShatter()
  if (ui.showDetail) {
    ui.showDetail = false
    ui.selectedRecordId = null
  }
})

</script>

<template>
  <div class="app" :class="[`presentation-mode-${presentation.mode.value}`, { 'is-chat-fullscreen': mobileChat }]" :style="mobileChat ? { '--chat-viewport-height': `${chatViewportHeight}px`, '--chat-viewport-top': `${chatViewportTop}px` } : undefined" :data-entry-ready="!!pageComponent">
    <div class="app-water" aria-hidden="true" />
    <PersonaBackdrop />
    <DesktopLayout>
      <AppSidebar>
        <template #music><MusicWidget v-if="presentation.mode.value === 'desktop'" :player="music" /></template>
      </AppSidebar>
    </DesktopLayout>
    <main class="main" tabindex="-1" @scroll.capture.passive="onPageScroll">
      <div v-if="IS_DEMO_PREVIEW && !mobileChat" class="preview-banner" role="note">
        <span>PUBLIC PREVIEW</span><i />演示环境 · 虚构样例数据，不会保存
      </div>
      <PresentationLayout :mode="presentation.mode.value">
        <Transition :css="false" mode="out-in" v-bind="routeMotion">
          <component :is="pageComponent" :key="renderedPage" v-bind="renderedPage === 'records' ? { date: renderedDate } : {}" />
        </Transition>
      </PresentationLayout>
      <BackToTop :target="topScrollTarget" />
      <div ref="routeWipe" class="route-wipe" aria-hidden="true">
        <i class="wipe-band wipe-band-back" /><i class="wipe-band wipe-band-front" />
        <span>{{ renderedCurtain }}</span>
      </div>
      <DetailPanel />
    </main>
    <BottomNav v-if="!mobileChat" :explore-open="mobileExploreOpen" :capture-open="mobileCaptureOpen"
      @explore="mobileExploreOpen = true" @create="mobileCaptureOpen = true" />
    <MobileExploreSheet :open="mobileExploreOpen" @close="mobileExploreOpen = false">
      <template #music><MusicWidget v-if="mobileExploreOpen" :player="music" /></template>
    </MobileExploreSheet>
    <MobileCapturePicker :open="mobileCaptureOpen" @close="mobileCaptureOpen = false"
      @diary="ui.openWriteModal()" @ledger="openLedgerCapture" />
    <WriteModal :show="ui.showWriteModal" @close="ui.closeWriteModal()" @saved="(record) => ui.highlightRecordId = record?.id ?? null" />
    <SummarySheet :show="ui.showSummarySheet" @close="ui.closeSummarySheet()" />
    <RecordReviewWorkspace />
    <ToastContainer />
    <AchievementNotifications />
    <DesktopPet v-if="desktopPetAllowed" />
  </div>
</template>

<style scoped>
.app { position: relative; isolation: isolate; z-index: 1; display: flex; height: 100dvh; background: #06123f; }
.app-water { position: absolute; inset: 0; z-index: -1; pointer-events: none; background: linear-gradient(155deg, #073e8588, #092d73c9 58%, #061746e3), url('/art/water-surface.webp') center top / cover; }
/* Let the mobile column shrink so each page can scroll within the viewport. */
.main { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; position: relative; }
@media (min-width: 900px) {
  .presentation-mode-mobile { flex-direction: column; }
}
.presentation-mode-desktop :deep(.sidebar) { display: flex; }
.presentation-mode-desktop :deep(.bottom-nav) { display: none; }
.presentation-mode-mobile :deep(.desktop-chrome) { display:none; }
.presentation-mode-mobile :deep(.sidebar) { display: none; }
.presentation-mode-mobile :deep(.bottom-nav) { display: flex; }
.presentation-mode-mobile { display:flex; flex-direction:column; --nav-height:76px; --page-bottom-clearance:24px; }
/* Reserve navigation space once, also when mobile mode is selected on a wide
   screen. Scrollbars and the chat composer end above the fixed navigation. */
.presentation-mode-mobile :deep(.main) { width:100%; max-width:720px; margin:0 auto; padding-bottom:calc(var(--nav-height) + var(--safe-bottom)); }
.presentation-mode-mobile:not(.is-chat-fullscreen) .main { padding-top: env(safe-area-inset-top, 0px); }
.presentation-mode-mobile :deep(.page:not(.chat-page) > .page-content) { padding-bottom:var(--page-bottom-clearance); }
.presentation-mode-mobile :deep(.chat-page > .page-content) { padding-bottom:12px; }
@media (max-width: 600px) {
  .presentation-mode-desktop :deep(.sidebar) { flex:0 0 64px; width:64px; padding:12px 4px; }
  .presentation-mode-desktop :deep(.brand-name), .presentation-mode-desktop :deep(.sidebar-date), .presentation-mode-desktop :deep(.sidebar-write) { display:none; }
  .presentation-mode-desktop :deep(.sidebar-bottom) { display:block; margin-top:auto; padding:0; }
  .presentation-mode-desktop :deep(.sidebar-bottom .settings-row) { display:flex; justify-content:center; padding:12px 0; font-size:0; }
  .presentation-mode-desktop :deep(.sidebar-bottom .settings-row svg) { display:block; }
  .presentation-mode-desktop :deep(.sidebar-bottom .presentation-mode-button) { justify-content:center; padding:12px 0; font-size:0; color:var(--cyan); }
  .presentation-mode-desktop :deep(.sidebar-bottom .presentation-mode-button svg) { display:block; }
  .presentation-mode-desktop :deep(.sidebar-bottom .pending) { display:none; }
  .presentation-mode-desktop :deep(.user-row), .presentation-mode-desktop :deep(.author), .presentation-mode-desktop :deep(.projects) { display:none; }
  .presentation-mode-desktop :deep(.brand) { justify-content:center; padding:0; }
  .presentation-mode-desktop :deep(.brand-mark) { font-size:32px; }
  .presentation-mode-desktop :deep(.nav-row) { justify-content:center; padding:8px; }
  .presentation-mode-desktop :deep(.nav-row span) { display:none; }
  .presentation-mode-desktop :deep(.nav-row svg) { width:22px; height:22px; }
  .presentation-mode-desktop :deep(.sidebar-music) { padding:8px 5px; }
  .presentation-mode-desktop :deep(.music-widget) { --dock-h:48px; }
  .presentation-mode-desktop :deep(.music-idle-hud), .presentation-mode-desktop :deep(.music-band), .presentation-mode-desktop :deep(.music-timeline), .presentation-mode-desktop :deep(.chassis-rail) { display:none; }
  .presentation-mode-desktop :deep(.music-chassis) { inset:0; }
  .presentation-mode-desktop :deep(.music-disclosure) { left:50%; top:50%; width:34px; height:34px; transform:translate(-50%, -50%); }
  .presentation-mode-desktop :deep(.music-disclosure::before) { inset:-6px; }
}
.presentation-mode-mobile.is-chat-fullscreen { position:fixed; top:var(--chat-viewport-top,0px); left:0; width:100%; height:var(--chat-viewport-height,100dvh); overflow:hidden; }
.presentation-mode-mobile.is-chat-fullscreen .main { padding-bottom:0; }
.presentation-mode-mobile.is-chat-fullscreen :deep(.chat-page > .page-content) { padding-bottom:0; }
.preview-banner { position: relative; z-index: 5; flex: 0 0 auto; min-height: 28px; display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 4px 18px; color: #ddfaff; background: #062f73e8; border-bottom: 1px solid #68e8f58c; font-size: 10px; letter-spacing: .04em; }
.preview-banner span { color: var(--cyan); font: italic 800 11px var(--font-display); letter-spacing: .08em; }
.preview-banner i { width: 1px; height: 12px; background: #82ddeb80; }
@media (max-width: 640px) { .preview-banner { justify-content: center; padding: 5px 8px; font-size: 9px; } }
@media (max-height:480px) and (max-width:899px) {
  .presentation-mode-mobile{--nav-height:52px}
  .presentation-mode-mobile :deep(.bottom-nav){padding-top:4px;padding-bottom:4px}
  .presentation-mode-mobile :deep(.nav-item){min-height:44px;flex-direction:row;justify-content:center;gap:3px}
  .presentation-mode-mobile :deep(.nav-icon){width:34px;height:36px}
  .presentation-mode-mobile :deep(.nav-create){width:50px;height:44px;flex-direction:row;gap:2px}
  .presentation-mode-mobile :deep(.nav-create svg){width:14px;height:14px;flex:none}
  .presentation-mode-mobile :deep(.chat-page > .page-content){padding-bottom:8px}
}
</style>
