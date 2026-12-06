import { computed, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { defineStore } from 'pinia'
import {
  addGrowthContribution as apiAddGrowthContribution,
  getGrowth as apiGetGrowth,
  getGrowthAxes as apiGetGrowthAxes,
  getGrowthEntries as apiGetGrowthEntries,
  updateGrowthAxes as apiUpdateGrowthAxes,
} from '@/api/growth'

export const useGrowthStore = defineStore('growth', () => {
  const auth = useAuthStore()
  let generation = 0
  const overview = ref(null)
  const axesDefinition = ref(null)
  const entries = ref([])
  const loading = ref(false)
  const saving = ref(false)
  const error = ref('')
  const configured = computed(() => axesDefinition.value?.configured ?? overview.value?.axes_configured ?? overview.value?.axesConfigured ?? null)
  watch(() => auth.user?.id, () => {
    generation++
    overview.value = null
    axesDefinition.value = null
    entries.value = []
    loading.value = false
    saving.value = false
    error.value = ''
  }, { flush: 'sync' })
  const axes = computed(() => overview.value?.axes || axesDefinition.value?.axes || [])
  const totalPoints = computed(() => Number(overview.value?.total_points ?? overview.value?.totalPoints ?? 0))
  const stage = computed(() => overview.value?.stage || null)
  const config = computed(() => axesDefinition.value?.config || axesDefinition.value?.growth_config || overview.value?.config || overview.value?.growth_config || null)

  async function fetchOverview() {
    const started = generation
    const response = await apiGetGrowth()
    if (started !== generation) return null
    overview.value = response.data || null
    return overview.value
  }

  async function fetchAxes(force = false) {
    if (!force && axesDefinition.value) return axesDefinition.value
    const started = generation
    const response = await apiGetGrowthAxes()
    if (started !== generation) return null
    const next = response.data
    if (Number(next?.version ?? 0) >= Number(axesDefinition.value?.version ?? 0)) axesDefinition.value = next || null
    return axesDefinition.value
  }

  async function fetchEntries() {
    const started = generation
    const response = await apiGetGrowthEntries()
    if (started !== generation) return []
    entries.value = Array.isArray(response.data) ? response.data : (response.data?.items || [])
    return entries.value
  }

  async function refresh() {
    const started = generation
    loading.value = true
    error.value = ''
    const results = await Promise.allSettled([fetchOverview(), fetchAxes(true), fetchEntries()])
    if (started !== generation) return false
    const failure = results.find(result => result.status === 'rejected')
    if (failure) error.value = failure.reason?.message || '成长数据暂时无法加载。'
    loading.value = false
    return results.every(result => result.status === 'fulfilled')
  }

  async function ensureConfigured() {
    if (configured.value === true) return true
    await fetchAxes(true).catch(() => null)
    return configured.value === true
  }

  async function saveAxes(nextAxes) {
    const started = generation
    const version = Number(axesDefinition.value?.version ?? overview.value?.axes_version ?? 0)
    saving.value = true
    error.value = ''
    try {
      const response = await apiUpdateGrowthAxes({ version, axes: nextAxes })
      if (started !== generation) return false
      axesDefinition.value = response.data
      await fetchOverview()
      return started === generation && configured.value === true
    } catch (err) {
      if (started !== generation) return false
      // A version conflict or lost response is resolved from server state before the user retries.
      await Promise.allSettled([fetchAxes(true), fetchOverview()])
      if (started !== generation) return false
      error.value = err.message || '五维定义没有保存，请核对最新定义后重试。'
      return false
    } finally {
      if (started === generation) saving.value = false
    }
  }

  async function addContribution({ dimensionId, points, reason, requestId }) {
    if (configured.value !== true) return false
    const started = generation
    saving.value = true
    error.value = ''
    try {
      const response = await apiAddGrowthContribution({ dimensionId, points, reason, requestId })
      if (started !== generation) return false
      if (response.data?.axes) overview.value = response.data
      await Promise.allSettled([fetchOverview(), fetchEntries()])
      return started === generation
    } catch (err) {
      if (started !== generation) return false
      // Do not retry a contribution automatically; refresh first because the server may have committed it.
      await Promise.allSettled([fetchOverview(), fetchEntries()])
      if (started !== generation) return false
      error.value = err.message || '提交结果暂时无法确认；已刷新账本，请先检查最近记录。'
      return false
    } finally {
      if (started === generation) saving.value = false
    }
  }

  return {
    overview, axesDefinition, entries, axes, totalPoints, stage, config, configured,
    loading, saving, error, refresh, fetchOverview, fetchAxes, fetchEntries,
    ensureConfigured, saveAxes, addContribution,
  }
})
