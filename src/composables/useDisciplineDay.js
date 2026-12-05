import { computed, onMounted, onUnmounted, ref, shallowRef, toValue, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { getDisciplineDay } from '@/api/discipline'
import { disciplineDate, nextShanghaiMidnight } from '@/utils/discipline'
import { shanghaiToday } from '@/utils/ledger'
import { IS_DEMO_PREVIEW } from '@/preview/mode'

const revision = ref(0)

export const disciplineRevision = revision

export function refreshDiscipline() {
  revision.value++
}

export function useDisciplineDay(requestedDate) {
  const auth = useAuthStore()
  const today = ref(shanghaiToday())
  let midnightTimer
  function refreshClock() {
    today.value = shanghaiToday()
    clearTimeout(midnightTimer)
    midnightTimer = setTimeout(refreshClock, nextShanghaiMidnight() + 10)
  }
  onMounted(() => {
    refreshClock()
    window.addEventListener('focus', refreshClock)
    document.addEventListener('visibilitychange', refreshClock)
  })
  onUnmounted(() => {
    clearTimeout(midnightTimer)
    window.removeEventListener('focus', refreshClock)
    document.removeEventListener('visibilitychange', refreshClock)
  })

  const date = computed(() => {
    const value = toValue(requestedDate)
    return value === 'today' ? today.value : disciplineDate(value)
  })
  const day = shallowRef(null)
  const loading = ref(false)
  const error = ref('')
  const canAccess = computed(() => !IS_DEMO_PREVIEW && auth.isAuthenticated)
  const canRead = computed(() => canAccess.value && !!date.value && date.value <= today.value)
  const editable = computed(() => day.value?.editable === true && day.value.date === today.value)
  const retry = ref(0)
  const reload = () => retry.value++

  watch([date, today, canRead, () => auth.token, () => auth.user?.id, revision, retry],
    async ([key, currentDay, allowed, token, owner], previous, onCleanup) => {
      if (!previous || key !== previous[0] || currentDay !== previous[1] ||
          token !== previous[3] || owner !== previous[4] || !allowed) day.value = null
      error.value = ''
      loading.value = allowed
      if (!allowed) return
      const controller = new AbortController()
      onCleanup(() => controller.abort())
      try {
        const result = await getDisciplineDay(key, controller.signal)
        if (controller.signal.aborted) return
        if (result.data?.date !== key) throw new Error('返回的清单日期不匹配')
        day.value = result.data
      } catch (failure) {
        if (!controller.signal.aborted) error.value = failure.message || '暂时无法读取自律清单'
      } finally {
        if (!controller.signal.aborted) loading.value = false
      }
    }, { immediate: true, flush: 'sync' })

  return { date, today, day, loading, error, canAccess, canRead, editable, reload }
}
