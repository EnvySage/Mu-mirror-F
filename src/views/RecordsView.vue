<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { usePresentationMode } from '@/composables/usePresentationMode'
import { useUIStore } from '@/stores/ui'
import { useRecordsStore } from '@/stores/records'
import { useSummariesStore } from '@/stores/summaries'
import { useStatsStore } from '@/stores/stats'
import { useTodoStore } from '@/stores/todo'
import { useToastStore } from '@/stores/toast'
import { MOOD_COLOR } from '@/constants/moodColor'
import { moodMap, typeMap, taskStatusMap } from '@/constants/tags'
import { dateLabel, formatFullDate, parseDate } from '@/utils/time'
import { shiftDay } from '@/utils/ledger'
import RecordCard from '@/components/molecules/RecordCard.vue'
import RecordWorkflowCard from '@/components/molecules/RecordWorkflowCard.vue'
import { useActionsStore } from '@/stores/actions'
import { recordDraftOf, recordIdOf, recordWorkflowState } from '@/utils/recordWorkflow'
import ActionCard from '@/components/organisms/ActionCard.vue'
import RecordsSidebar from '@/components/organisms/RecordsSidebar.vue'
import PageMasthead from '@/components/molecules/PageMasthead.vue'
import { useDisciplineDay } from '@/composables/useDisciplineDay'
import { useDialogFocus, prepareDialogFocusHandoff } from '@/composables/useDialogFocus'
import { stableVariant, prefersReducedMotion } from '@/motion/core'
import { useListMotion } from '@/motion/useListMotion'
import { useOverlayMotion } from '@/motion/useOverlayMotion'
import { reportAchievementActivity } from '@/api/achievements'
import { disciplineLink } from '@/utils/discipline'

const props = defineProps({
  date: { type: String, default: null },
})

const ui = useUIStore()
const router = useRouter()
const route = useRoute()
watch(() => route.query.record, id => {
  if (route.name === 'records' && typeof id === 'string' && /^\d+$/.test(id)) ui.openRecordDetail(id)
}, { immediate: true })
const presentation = usePresentationMode()
const isMobile = computed(() => presentation.mode.value === 'mobile')
const recordsStore = useRecordsStore()
const summariesStore = useSummariesStore()
const statsStore = useStatsStore()
const todoStore = useTodoStore()
const toast = useToastStore()
const deleteProposal = ref(null)
const actions = useActionsStore()
const workflowCards = computed(() => actions.recordWorkflows.filter(card => {
  if (card.state === 'SUCCEEDED') return false
  const date = dateKey(card.created_at || card.createdAt)
  if (filterDate.value && date !== filterDate.value) return false
  if (selectedTag.value && !(recordDraftOf(card).segments || []).some(s => s.tags?.includes(selectedTag.value))) return false
  return true
}))

const recordFilter = ref('all')
const selectedTag = ref('')
const selectedMood = ref('')
const selectedType = ref('')
const filtersOpen = ref(false)
const filterDialog = ref(null)
const filterToggleEl = ref(null)
const filterPopoverStyle = ref({})
const filterAnchoredAbove = ref(false)
function updateFilterPopoverPosition() {
  if (!isMobile.value || !filtersOpen.value || !filterToggleEl.value) return
  const rect = filterToggleEl.value.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const rightOffset = Math.max(10, Math.round(vw - rect.right))
  const width = Math.min(vw - rightOffset - 10, 392)
  const panelRightEdge = vw - rightOffset
  const triggerCenter = rect.left + rect.width / 2
  const arrowOffset = Math.max(18, Math.min(width - 26, Math.round(panelRightEdge - triggerCenter)))
  const spaceBelow = vh - rect.bottom - 14
  const above = spaceBelow < 210 && rect.top > 220
  filterAnchoredAbove.value = above
  if (above) {
    const bottomOffset = Math.max(12, Math.round(vh - rect.top + 8))
    const maxHeight = Math.max(175, Math.round(rect.top - 20))
    filterPopoverStyle.value = {
      '--filter-top': 'auto',
      '--filter-bottom': `${bottomOffset}px`,
      '--filter-right': `${rightOffset}px`,
      '--filter-width': `${width}px`,
      '--filter-max-h': `${maxHeight}px`,
      '--filter-arrow-right': `${arrowOffset}px`,
    }
    return
  }
  const top = Math.max(12, Math.min(Math.round(rect.bottom + 8), vh - 215))
  const maxHeight = Math.max(180, Math.round(vh - top - 14))
  filterPopoverStyle.value = {
    '--filter-top': `${top}px`,
    '--filter-bottom': 'auto',
    '--filter-right': `${rightOffset}px`,
    '--filter-width': `${width}px`,
    '--filter-max-h': `${maxHeight}px`,
    '--filter-arrow-right': `${arrowOffset}px`,
  }
}
function openFilters() {
  if (filtersOpen.value) { closeFilters(); return }
  filtersOpen.value = true
  updateFilterPopoverPosition()
}
function closeFilters() { filtersOpen.value = false }
useDialogFocus(() => isMobile.value && filtersOpen.value, filterDialog, '#record-filter-title', closeFilters)
watch(isMobile, mobile => { if (!mobile) closeFilters() })
const filterCount = computed(() => [selectedTag, selectedMood, selectedType].filter(filter => filter.value).length)
const moodFilterOptions = Object.entries(moodMap).map(([value, label]) => ({ value, label }))
const typeFilterOptions = computed(() => Object.entries(typeMap).map(([value, label]) => ({
  value,
  label: value === 'plan' ? '待办（旧记录）' : label,
})))
function filterParams() {
  return { ...(selectedTag.value ? { tags: selectedTag.value } : {}), ...(selectedMood.value ? { mood: selectedMood.value } : {}), ...(selectedType.value ? { contentType: selectedType.value } : {}) }
}
const recordFilters = [{ key:'all',label:'全部记录' },{ key:'record_only',label:'仅记录' },{ key:'reviewing',label:'待审核' },{ key:'done',label:'已入库' }]
const filterDate = computed(() => props.date || (ui.sidebarSelectedDate ? formatDateStr(ui.sidebarSelectedDate) : null))
const {
  date: disciplineDate, today: disciplineToday, day: disciplineDay, canRead: canReadDiscipline,
  editable: disciplineEditable, loading: disciplineLoading, error: disciplineError, reload: reloadDiscipline,
} = useDisciplineDay(() => filterDate.value || 'today')
const disciplineOverview = computed(() => {
  const isToday = disciplineDate.value === disciplineToday.value
  if (!canReadDiscipline.value || (!isToday && !disciplineDay.value?.total && !disciplineError.value)) return null
  return {
    date: disciplineDate.value, day: disciplineDay.value, isToday, editable: disciplineEditable.value,
    loading: disciplineLoading.value, error: disciplineError.value,
  }
})
const showMobileDiscipline = computed(() => canReadDiscipline.value &&
  (disciplineDate.value === disciplineToday.value || disciplineDay.value?.total > 0))
const listRoot = ref(null)
let viewAlive = true
let highlightTimer = null
function clearHighlightLater(id) {
  clearTimeout(highlightTimer)
  highlightTimer = setTimeout(() => { if (String(ui.highlightRecordId) === String(id)) ui.highlightRecordId = null }, 1800)
}
const dayNumber = new Intl.DateTimeFormat('en', { timeZone:'Asia/Shanghai',day:'2-digit' }).format(new Date())
const dayMonth = new Intl.DateTimeFormat('en', { timeZone:'Asia/Shanghai',month:'short' }).format(new Date())
const shanghaiDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' })
const shanghaiWeekday = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', weekday: 'short' })
const shanghaiTime = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const writeDate = computed(() => disciplineToday.value.slice(5).replace('-', '.'))
const writeWeekday = computed(() => shanghaiWeekday.format(new Date(`${disciplineToday.value}T00:00:00+08:00`)))
const yesterday = computed(() => shiftDay(disciplineToday.value, -1))

function mobileRecordTime(value) {
  if (!value) return ''
  const date = parseDate(value)
  return Number.isNaN(+date) ? '' : shanghaiTime.format(date)
}

const entries = computed(() => {
  const replaced = new Set(workflowCards.value.map(recordIdOf).filter(id => id != null).map(String))
  return [...recordsStore.records.filter(r => !replaced.has(String(r.id))), ...workflowCards.value.map(card => ({
    id: `action:${card.id}`, _action: card, status: recordWorkflowState(card).key === 'review' ? 'reviewing' : 'processing', created_at: card.created_at || card.createdAt,
  }))]
})
const pendingCount = computed(() => isMobile.value
  ? entries.value.filter(record => record.status === 'reviewing').length
  : recordsStore.pendingRecords.length)

const grouped = computed(() => {
  const groups = {}
  entries.value.forEach(r => {
    if (recordFilter.value !== 'all' && r.status !== recordFilter.value) return
    const key = dateKey(r.created_at)
    if (!groups[key]) groups[key] = []
    groups[key].push(r)
  })
  return Object.keys(groups)
    .sort()
    .reverse()
    .map(k => ({ dateKey: k, label: isMobile.value ? mobileDateLabel(k) : dateLabel(groups[k][0].created_at), items: groups[k].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))) }))
})
useListMotion(listRoot, () => JSON.stringify(grouped.value.map(group => [group.dateKey, group.items.map(record => [record.id, record.status])])))

const tagOptions = computed(() => {
  const values = new Set()
  for (const record of recordsStore.records) {
    for (const chunk of record.chunks || []) {
      const tags = chunk.metadata?.userTags ?? chunk.metadata?.user_tags ?? chunk.metadata?.tags ?? []
      if (Array.isArray(tags)) tags.forEach(tag => { if (tag) values.add(String(tag)) })
    }
  }
  if (selectedTag.value) values.add(selectedTag.value)
  return [...values].sort((a, b) => a.localeCompare(b, 'zh-CN'))
})
const filterFields = computed(() => [
  { label: '自由标签', all: '全部标签', model: selectedTag, options: tagOptions.value.map(tag => ({ value: tag, label: tag })) },
  { label: '情绪', all: '全部情绪', model: selectedMood, options: moodFilterOptions },
  { label: '内容类型', all: '全部类型', model: selectedType, options: typeFilterOptions.value },
].map(field => ({
  ...field,
  ariaLabel: `按${field.label}筛选`,
  options: [{ value: '', label: field.all }, ...field.options],
})))

function dateKey(dateStr) {
  const d = new Date(String(dateStr).replace(' ', 'T'))
  if (isMobile.value && !Number.isNaN(+d)) return shanghaiDate.format(d)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function mobileDateLabel(key) {
  const [year, month, day] = key.split('-')
  if (!Number(year) || !Number(month) || !Number(day)) return '日期未知'
  return `${year === disciplineToday.value.slice(0, 4) ? '' : `${year} 年 `}${Number(month)} 月 ${Number(day)} 日`
}

const pendingDraftCount = computed(() => workflowCards.value.filter(card => recordWorkflowState(card).key !== 'done').length)

const countText = computed(() => {
  const n = recordsStore.totalCount
  const pending = pendingDraftCount.value
  if (!n && !pending) return ''
  const todayCount = recordsStore.records.filter(r => dateKey(r.created_at) === dateKey(new Date().toISOString())).length
  if (pending > 0) return `${n} 条已保存（今天 ${todayCount} 条） · ${pending} 条待整理/确认`
  return `${n} 条记录 · 今天 ${todayCount} 条`
})

const mastheadDescription = computed(() => {
  if (filterDate.value) return formatFullDate(new Date(filterDate.value + 'T00:00:00'))
  return '把此刻的念头，写进记忆的时间轴'
})

const subtitle = computed(() => {
  if (filterDate.value) return formatFullDate(new Date(filterDate.value + 'T00:00:00'))
  return countText.value
})

function formatDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const visibleRecordIds = computed(() => new Set(grouped.value.flatMap(group => group.items.map(r => String(r.id)))))
const highlightedRecordHidden = computed(() => !!ui.highlightRecordId
  && !recordsStore.loading
  && !recordsStore.error
  && (filterDate.value || filterCount.value || recordFilter.value !== 'all')
  && !visibleRecordIds.value.has(String(ui.highlightRecordId)))
function clearRecordFilters() {
  selectedTag.value = ''
  selectedMood.value = ''
  selectedType.value = ''
}
async function revealHighlightedRecord() {
  if (props.date && await router.push({ name: 'records' })) return
  recordFilter.value = 'all'
  clearRecordFilters()
  ui.sidebarSelectedDate = null
}

const visibleArrival = computed(() => {
  const id = ui.highlightRecordId
  return id && visibleRecordIds.value.has(String(id)) ? id : null
})
watch(visibleArrival, async id => {
  if (!id) return
  await nextTick()
  if (!viewAlive || visibleArrival.value !== id) return
  const row = listRoot.value?.querySelector(`[data-object-source="record"][data-object-id="${CSS.escape(String(id))}"]`)
  if (!row) return
  row.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })
  clearHighlightLater(id)
}, { flush: 'post', immediate: true })

function loadVisibleRecords() {
  const date = filterDate.value
  const params = filterParams()
  return recordsStore.fetchRecords(date ? { ...params, startDate: date, endDate: date } : params)
}

// ---- 侧栏形态：≥1440px 常驻右栏；窄屏（手机/平板）FAB + 抽屉 ----
// Keep the sidebar pinned above 1440px.
const WIDE_QUERY = '(min-width: 1440px)'
const wideMql = window.matchMedia(WIDE_QUERY)
const wideViewport = ref(wideMql.matches)
const isWide = computed(() => wideViewport.value && !isMobile.value)
// Narrow-screen sidebar drawer.
const showSidebarDrawer = ref(false)
const drawerEl = ref(null)
const drawerFocusOpen = ref(false)
const drawerMotion = useOverlayMotion({ direction: 'right', distance: 0 })
const drawerFocus = useDialogFocus(() => drawerFocusOpen.value, drawerEl, '.sidebar-drawer-close', () => { showSidebarDrawer.value = false })
watch(showSidebarDrawer, open => { if (open) drawerFocusOpen.value = true })
function afterDrawerLeave() { if (!showSidebarDrawer.value) drawerFocusOpen.value = false }

function onWideChange(e) {
  wideViewport.value = e.matches
}
watch(isWide, wide => { if (wide) showSidebarDrawer.value = false })

onMounted(async () => {
  const request = loadVisibleRecords()
  // 侧栏数据源：每日总结（只取最近 7 篇，全量浏览由「全部」弹窗游标分页）+ stats（30s 缓存，两页共用）
  summariesStore.fetchList({ limit: 7 })
  statsStore.fetchStats()
  wideMql.addEventListener('change', onWideChange)
  window.addEventListener('resize', updateFilterPopoverPosition)
  await request
  if (!recordsStore.error && localStorage.getItem('mirror.home-page') === 'records') reportAchievementActivity('home.opened', 'records')
})

watch([filterDate, selectedTag, selectedMood, selectedType], loadVisibleRecords)
watch(() => ui.highlightRecordId, id => {
  if (id) loadVisibleRecords()
})

// ---- 列表级轮询：存在 processing 记录时每 3s 重拉 ----
let pollTimer = null

function stopListPolling() {
  if (pollTimer) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
}

function scheduleListPolling() {
  stopListPolling()
  if (!viewAlive) return
  if (!recordsStore.processingRecords.length) return
  pollTimer = setTimeout(async () => {
    await loadVisibleRecords()
    scheduleListPolling()
  }, 3000)
}

watch(() => recordsStore.processingRecords.length, (n) => {
  if (n > 0 && !pollTimer) scheduleListPolling()
  if (n === 0) stopListPolling()
}, { immediate: true })


watch(() => recordsStore.processingRecords.length, (n, prev) => {
  if (n !== 0 || !prev) return
  todoStore.fetch()
  statsStore.fetchStats(30, true)
})

onBeforeUnmount(() => {
  viewAlive = false
  clearTimeout(highlightTimer)
  stopListPolling()
  wideMql.removeEventListener('change', onWideChange)
  window.removeEventListener('resize', updateFilterPopoverPosition)
})

function openRecord(id, event) {
  ui.captureDetailOrigin(event?.currentTarget, id)
  const activities = []
  for (const [value, filter] of [['mood', selectedMood.value], ['type', selectedType.value], ['tag', selectedTag.value]]) {
    if (filter) activities.push({ kind: 'record.filtered', subjectId: id, otherId: filter, value })
  }
  if (filterDate.value) activities.push({ kind: 'calendar.viewed', subjectId: id, otherId: filterDate.value, value: 'date' })
  ui.openRecordWithActivity(id, activities)
}


function openTodoRecord(recordId) {
  if (!recordId) return
  ui.selectedRecordId = recordId
  ui.showDetail = true
}

// Open daily summaries.
function openSummarySheet() {
  ui.openSummarySheet()
}


function onDrawerOpenRecord(recordId) {
  prepareDialogFocusHandoff()
  showSidebarDrawer.value = false
  openTodoRecord(recordId)
}

function onDrawerOpenSummaries() {
  prepareDialogFocusHandoff()
  showSidebarDrawer.value = false
  openSummarySheet()
}

// Prepare deletion.
async function onDeleteRecord(record) {
  const proposal = await recordsStore.deleteRecord(record.id)
  if (proposal) deleteProposal.value = proposal
  else toast.error(recordsStore.error || '删除确认卡准备失败，请重试')
}

async function onDeleteActionUpdated(card) {
  deleteProposal.value = card?.state === 'PENDING' || card?.state === 'EXECUTING' || card?.state === 'FAILED' ? card : null
  if (card?.state === 'SUCCEEDED') {
    toast.success('记录已删除，关联成长贡献已按预览移除')
    await loadVisibleRecords()
    statsStore.fetchStats(30, true)
  } else if (card?.state === 'CANCELLED') {
    toast.info('已取消删除，记录保持不变')
  }
}

// Failed records reopen the review flow.
function onRetryRecord(record) {
  ui.selectedRecordId = record.id
  ui.showDetail = true
}
</script>

<template>
  <div class="page records-page" :class="{ 'records-mobile': isMobile }">
    <div class="page-content">
      <header v-if="isMobile" class="masthead mobile-record-masthead">
        <div class="mobile-record-heading"><h1>日常记录</h1><span aria-hidden="true">DAILY RECORDS</span></div>
        <div class="mobile-record-head-actions">
          <button type="button" class="mobile-record-summary" aria-haspopup="dialog" @click="openSummarySheet">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v15h16V9ZM14 3v6h6M8 13h8M8 17h5" /></svg>
            每日总结
          </button>
          <button type="button" class="record-overview-toggle" aria-label="打开概览侧栏" title="概览"
            aria-haspopup="dialog" @click="showSidebarDrawer = true">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/></svg>
          </button>
        </div>
      </header>
      <PageMasthead v-else title="日常记录" english="DAILY RECORDS" :description="mastheadDescription">
        <button type="button" class="p3-button secondary" aria-haspopup="dialog" @click="openSummarySheet">每日总结</button>
      </PageMasthead>
      <ActionCard v-if="deleteProposal" :proposal="deleteProposal" @updated="onDeleteActionUpdated" />
      <section v-if="isMobile" class="mobile-record-actions" aria-label="记录此刻">
        <button class="record-capture mobile-record-write" type="button" aria-label="写日记" @click="ui.openWriteModal()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 20 1-6L16 2l5 5L9 19ZM13 5l5 5" /></svg>
          <span>写日记</span><time :datetime="disciplineToday" aria-hidden="true"><strong>{{ writeDate }}</strong><small>{{ writeWeekday }}</small></time>
        </button>
        <div class="mobile-record-shortcuts" :class="{ 'has-discipline': showMobileDiscipline }">
          <button class="record-chat-entry" type="button" @click="router.push({ name: 'chat' })">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 15a2 2 0 0 1-2 2H8l-4 3V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2ZM8 9h8M8 13h5" /></svg>
            <span>对话</span><b aria-hidden="true">↗</b>
          </button>
          <RouterLink v-if="showMobileDiscipline" class="record-discipline-link" :to="disciplineLink(disciplineDate)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="1"/><path d="m7 12 3 3 7-7"/></svg>
            <span>{{ disciplineDate === disciplineToday ? '今日自律' : '当天自律' }}</span>
            <strong v-if="disciplineDay?.total">{{ disciplineDay.completed }}/{{ disciplineDay.total }}</strong>
            <small v-else-if="disciplineDay && disciplineEditable">添加任务</small>
            <b v-else aria-hidden="true">↗</b>
          </RouterLink>
        </div>
      </section>
      <section v-else class="record-intro" aria-label="记录此刻">
        <div class="record-date"><strong>{{ dayNumber }}</strong><span>{{ dayMonth }}<small>此刻的你</small></span></div>
        <div class="record-intro-copy">
          <h2>把今天，留给以后的自己。</h2>
          <button class="record-capture" @click="ui.openWriteModal()"><span>此刻，有什么想记下来？</span><b aria-hidden="true">＋</b></button>
          <RouterLink v-if="disciplineDay?.total" class="record-discipline-link" :to="disciplineLink(disciplineDay.date)">
            {{ disciplineEditable ? '今日自律' : '当天自律' }} <strong>{{ disciplineDay.completed }}/{{ disciplineDay.total }}</strong>
          </RouterLink>
        </div>
      </section>
      <div class="record-toolbar">
        <div class="record-filters" role="group" aria-label="记录状态">
          <button v-for="filter in recordFilters" :key="filter.key" type="button"
            :class="{ selected: recordFilter === filter.key }" :aria-pressed="recordFilter === filter.key"
            @click="recordFilter = filter.key">
            {{ filter.label }}<span v-if="filter.key === 'reviewing' && pendingCount">{{ pendingCount }}</span>
          </button>
        </div>
        <button v-if="isMobile" ref="filterToggleEl" type="button" class="record-filter-toggle"
          :aria-expanded="filtersOpen" aria-controls="record-filter-dialog" aria-haspopup="dialog" @click="openFilters">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
            <path d="M2 5h4m3 0h5M6 3v4m-4 4h8m3 0h1m-4-2v4" />
          </svg>
          筛选<span v-if="filterCount">{{ filterCount }}</span>
        </button>
        <div v-else class="record-filter-fields">
          <label v-for="field in filterFields" :key="field.label" class="record-tag-filter">{{ field.label }}
            <select v-model="field.model.value" :aria-label="field.ariaLabel">
              <option v-for="option in field.options" :key="option.value" :value="option.value">{{ option.label }}</option>
            </select>
          </label>
        </div>
        <span v-if="!isMobile || filterDate" class="record-count">{{ subtitle }}</span>
      </div>
      <div v-if="highlightedRecordHidden" class="record-arrival-notice" role="status">新记录已保存，但当前筛选中看不到。<button @click="revealHighlightedRecord">查看新记录</button></div>
      <!-- 桌面双栏：记录列（fluid）+ 侧栏 320px（≥1440px 显示，sticky） -->
      <div class="records-layout">
        <div ref="listRoot" class="records-main">
          <!-- 加载状态 -->
          <div v-if="recordsStore.loading && !grouped.length" class="loading-state">
            <span class="spinner" style="width:22px;height:22px" />
          </div>

          <div v-else-if="recordsStore.error" class="records-error" role="alert"><p>{{ recordsStore.error }}</p><button class="p3-button secondary" @click="loadVisibleRecords">重新加载</button></div>
          <!-- 空状态 -->
          <div v-else-if="grouped.length === 0" class="empty-state">
            <div class="empty-icon">
              <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>
            </div>
            <div class="empty-title">{{ recordsStore.records.length ? '这个分类下暂时没有记录' : '还没有记录' }}</div>
            <div class="empty-desc">写下此刻的一件小事，让生活开始留下痕迹</div>
          </div>

          <!-- 日期分组列表（≥1200px 双列网格，日期分隔条跨双列） -->
          <div v-else class="records-grid">
              <section v-for="(group, groupIndex) in grouped" :key="group.dateKey" :class="['records-day', stableVariant(group.dateKey, 2) ? 'rail-offset-b' : 'rail-offset-a']" :aria-label="group.label">
                <aside class="date-rail">
                  <span class="date-rail-dot" />
                  <strong v-if="isMobile && group.dateKey === disciplineToday">今天</strong>
                  <strong v-else-if="isMobile && group.dateKey === yesterday">昨天</strong>
                  <time>{{ group.label }}</time><small>{{ group.items.length }} 条</small>
                </aside>
                <div class="records-day-flow">
                  <template v-for="(record, recordIndex) in group.items" :key="record.id">
                  <RecordWorkflowCard v-if="record._action" :proposal="record._action"
                    :queue-number="group.items.slice(0, recordIndex + 1).filter(item => item._action).length"
                    :mobile-row="isMobile" :row-time="isMobile ? mobileRecordTime(record.created_at) : ''"
                    @open="ui.openRecordReview(record._action.id)" />
                  <RecordCard
                    v-else
                    :record="record"
                    :editorial="!isMobile"
                    :mobile-row="isMobile"
                    :row-time="isMobile ? mobileRecordTime(record.created_at) : ''"
                    :active="ui.selectedRecordId === record.id"
                    :featured="isMobile ? groupIndex === 0 && recordIndex === 0 : stableVariant(record.id, 7) === 0"
                    :layout-variant="stableVariant(record.id)"
                    :arrival="String(ui.highlightRecordId) === String(record.id)"
                    @open="openRecord(record.id, $event)"
                    @delete="onDeleteRecord"
                    @retry="onRetryRecord"
                  />
                  </template>
                </div>
              </section>
          </div>
        </div>

        <!-- 宽屏（≥1440px）：侧栏常驻右栏；窄屏由下方 FAB + 抽屉承载，此处不渲染 -->
        <div v-if="isWide" class="records-aside">
          <RecordsSidebar class="records-aside-shell"
            :discipline="disciplineOverview" @reload-discipline="reloadDiscipline"
            @open-record="openTodoRecord"
            @open-summaries="openSummarySheet"
          />
        </div>
      </div>
    </div>

    <!-- 桌面紧凑布局使用悬浮入口。 -->
    <button
      v-if="!isMobile && !isWide"
      type="button"
      class="sidebar-fab"
      aria-label="打开概览侧栏"
      title="概览"
      @click="showSidebarDrawer = true"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>
      </svg>
    </button>

    <!-- 侧栏抽屉（Teleport to body：脱离页面滚动容器；点遮罩/关闭收起） -->
    <Teleport to="body">
      <div v-if="isMobile && filtersOpen" class="record-filter-backdrop" @click.self="closeFilters">
        <section id="record-filter-dialog" ref="filterDialog" class="record-filter-sheet"
          :class="{ 'is-above': filterAnchoredAbove }" :style="filterPopoverStyle"
          role="dialog" aria-modal="true" aria-labelledby="record-filter-title">
          <header class="record-filter-sheet-head">
            <div class="record-filter-head-title">
              <h2 id="record-filter-title" tabindex="-1">筛选记录</h2>
              <span v-if="filterCount" class="record-filter-active-badge">{{ filterCount }} 项</span>
            </div>
            <div class="record-filter-head-actions">
              <button type="button" class="record-filter-reset" :disabled="!filterCount" @click="clearRecordFilters">重置</button>
              <button type="button" class="record-filter-done" @click="closeFilters">完成</button>
            </div>
          </header>
          <div class="record-filter-sheet-body">
            <section v-for="field in filterFields" :key="field.label" class="record-filter-group"
              :class="{ 'is-inline-group': field.options.length <= 1 }" role="group" :aria-label="field.label">
              <div class="record-filter-group-bar">
                <h3>{{ field.label }}</h3>
                <span v-if="field.options.length > 4" class="record-filter-swipe-hint" aria-hidden="true">左右滑动</span>
              </div>
              <div class="record-filter-options">
                <button v-for="option in field.options" :key="option.value" type="button"
                  :aria-pressed="field.model.value === option.value" @click="field.model.value = option.value">
                  {{ option.label }}
                </button>
              </div>
            </section>
          </div>
        </section>
      </div>
      <Transition :css="false" v-bind="drawerMotion.backdropHooks">
        <div v-if="showSidebarDrawer" class="sidebar-overlay" @click="showSidebarDrawer = false" />
      </Transition>
      <Transition :css="false" v-bind="drawerMotion.panelHooks" @after-enter="drawerFocus.focusInitial" @after-leave="afterDrawerLeave">
        <div v-if="showSidebarDrawer" ref="drawerEl" class="sidebar-drawer" role="dialog" aria-label="概览侧栏" aria-modal="true" tabindex="-1">
          <div class="sidebar-drawer-head">
            <span class="sidebar-drawer-title">概览</span>
            <button type="button" class="sidebar-drawer-close" @click="showSidebarDrawer = false">关闭</button>
          </div>
          <div class="sidebar-drawer-body">
            <RecordsSidebar class="records-aside-shell"
              :discipline="disciplineOverview" @reload-discipline="reloadDiscipline"
              @open-record="onDrawerOpenRecord"
              @open-summaries="onDrawerOpenSummaries"
            />
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped src="@/assets/styles/records-view.css"></style>
<style scoped src="@/assets/styles/persona-records.css"></style>
