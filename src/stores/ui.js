import { ref, computed } from 'vue'
import { defineStore } from 'pinia'

export const useUIStore = defineStore('ui', () => {
  const navigationGuards = new Map()
  let approvedNavigationPath = null
  function registerNavigationGuard(key, guard) {
    navigationGuards.set(key, guard)
    return () => { if (navigationGuards.get(key) === guard) navigationGuards.delete(key) }
  }
  function confirmNavigationDrafts() {
    for (const guard of navigationGuards.values()) if (guard() === false) return false
    return true
  }
  function approveNavigation(path) { approvedNavigationPath = path }
  function consumeNavigationApproval(path) {
    const approved = approvedNavigationPath === path
    approvedNavigationPath = null
    return approved
  }
  /** @type {import('vue').Ref<'records' | 'calendar' | 'mirror' | 'settings'>} */
  const currentPage = ref('records')

  const isMobile = ref(window.innerWidth < 900)

  const showWriteModal = ref(false)
  const selectedRecordActionId = ref(null)
  function openRecordReview(id) {
    selectedRecordId.value = null
    showDetail.value = false
    selectedRecordActionId.value = id
  }

  /** 未设置五维时，想继续写日记的来源与待恢复动作 */
  const pendingGrowthSetup = ref(null)
  const pendingChatQuickAction = ref(null)
  function requestGrowthSetup(source) { pendingGrowthSetup.value = { source, requestedAt: Date.now() } }
  function consumeGrowthSetup() { const pending = pendingGrowthSetup.value; pendingGrowthSetup.value = null; return pending }

  /** 每日总结 sheet（数据源 GET /api/summaries） */
  const showSummarySheet = ref(false)

  /** 侧边栏日历选中的日期（桌面端用） @type {import('vue').Ref<Date | null>} */
  const sidebarSelectedDate = ref(null)

  /** @type {import('vue').Ref<string | null>} */
  const selectedRecordId = ref(null)
  const recordAchievement = ref(null)
  function openRecordWithActivity(id, activities = []) {
    recordAchievement.value = { recordId: String(id), activities: Array.isArray(activities) ? activities : [activities] }
    selectedRecordId.value = id
    showDetail.value = true
  }

  /** @type {import('vue').Ref<'view' | 'review' | 'processing' | 'failed'>} */
  const detailMode = ref('view')

  const showDetail = ref(false)
  /** 当前详情的视觉来源，仅保存可恢复来源所需的几何信息。 */
  const detailOrigin = ref(null)
  const highlightRecordId = ref(null)
  const detailDraftDirty = ref(false)

  function captureDetailOrigin(element, recordId) {
    const rect = element?.getBoundingClientRect?.()
    detailOrigin.value = rect && rect.width && rect.height
      ? { type: 'record', id: String(recordId), rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height } }
      : null
  }

  function switchPage(page, alreadyGuarded = false) {
    if (!alreadyGuarded && !confirmNavigationDrafts()) return false
    currentPage.value = page
    showDetail.value = false
    selectedRecordId.value = null
    recordAchievement.value = null
    detailOrigin.value = null
    return true
  }

  function openWriteModal() {
    showWriteModal.value = true
  }

  function closeWriteModal() {
    showWriteModal.value = false
  }

  function openSummarySheet() {
    showSummarySheet.value = true
  }

  function closeSummarySheet() {
    showSummarySheet.value = false
  }

  return {
    selectedRecordActionId,
    openRecordReview,
    currentPage,
    registerNavigationGuard,
    confirmNavigationDrafts,
    approveNavigation,
    consumeNavigationApproval,
    isMobile,
    pendingGrowthSetup,
    pendingChatQuickAction,
    requestGrowthSetup,
    consumeGrowthSetup,
    showWriteModal,
    showSummarySheet,
    sidebarSelectedDate,
    selectedRecordId,
    recordAchievement,
    openRecordWithActivity,
    detailMode,
    showDetail,
    detailOrigin,
    highlightRecordId,
    detailDraftDirty,
    captureDetailOrigin,
    switchPage,
    openWriteModal,
    closeWriteModal,
    openSummarySheet,
    closeSummarySheet,
  }
})
