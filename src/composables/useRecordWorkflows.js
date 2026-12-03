import { watch, onBeforeUnmount } from 'vue'
import { useActionsStore } from '@/stores/actions'
import { useAuthStore } from '@/stores/auth'
import { useStatsStore } from '@/stores/stats'
import { useGrowthStore } from '@/stores/growth'
import { useToastStore } from '@/stores/toast'
import { useUIStore } from '@/stores/ui'
import { useTodoStore } from '@/stores/todo'
import { recordWorkflowState, recordIdOf, recordDraftOf, recordSuggestionStatus } from '@/utils/recordWorkflow'

export function useRecordWorkflows() {
  const actions = useActionsStore(), auth = useAuthStore()
  const toast = useToastStore(), stats = useStatsStore(), growth = useGrowthStore()
  const ui = useUIStore()
  let timer, alive = true, generation = 0, fetching = false
  const announced = new Map()
  let warnedOffline = false
  const needsRefresh = card => recordWorkflowState(card).moving ||
    (card.state === 'PENDING' && recordSuggestionStatus(recordDraftOf(card)) === 'PENDING')
  async function refresh() {
    if (!alive || !auth.user?.id || fetching || document.hidden) return
    fetching = true
    const owner = auth.user.id, epoch = generation
    const previousStates = new Map(actions.recordWorkflows.map(card => [card.id, card.state]))
    try {
      const isCurrent = () => alive && owner === auth.user?.id && epoch === generation
      const list = await actions.loadRecordWorkflows({ isCurrent })
      if (!isCurrent()) return
      warnedOffline = false
      for (const item of list) {
        const card = actions.byId[item.id]
        if (!card) continue
        const previous = announced.get(card.id) ?? previousStates.get(card.id)
        announced.set(card.id, card.state)
        if (card.state === 'SUCCEEDED') {
          const id = recordIdOf(card)
          if (previous && previous !== 'SUCCEEDED') {
            if (id != null && previousStates.get(card.id) !== 'SUCCEEDED') ui.highlightRecordId = id
            toast.success('记录已保存，后台整理完成')
            useTodoStore().refreshAfterAction().catch(() => {})
            stats.fetchStats(30, true).catch(() => {})
            growth.refresh().catch(() => {})
          }
        }
      }
    } catch {
      if (alive && epoch === generation && !warnedOffline && actions.recordWorkflows.some(needsRefresh)) {
        warnedOffline = true
        toast.warning('暂时连不上服务。草稿仍在，恢复连接后会刷新整理状态。')
      }
    }
    finally { fetching = false }
  }
  function schedule() {
    clearTimeout(timer)
    if (!alive || !auth.user?.id) return
    const active = actions.recordWorkflows.some(needsRefresh)
    timer = setTimeout(async () => { await refresh(); schedule() }, active ? 1500 : 15000)
  }
  watch(() => auth.user?.id, () => {
    generation++; actions.clear(); announced.clear(); warnedOffline = false
    ui.selectedRecordActionId = null
    ui.highlightRecordId = null
    refresh().finally(schedule)
  }, { immediate: true })
  watch(() => actions.recordWorkflows.some(needsRefresh), schedule)
  const resume = () => { if (!document.hidden) refresh().finally(schedule) }
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('focus', resume)
  onBeforeUnmount(() => { alive = false; clearTimeout(timer); document.removeEventListener('visibilitychange', resume); window.removeEventListener('focus', resume) })
}
