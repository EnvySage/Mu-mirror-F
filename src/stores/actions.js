import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useTodoStore } from '@/stores/todo'
import { useToastStore } from '@/stores/toast'
import { listActions, listRecordWorkflows, getAction, editAction, confirmAction, cancelAction, prepareAction as apiPrepareAction } from '@/api/actions'
import { canEditRecordWorkflow, isRecordWorkflow, recordWorkflowNotice, rejectStaleRecordAction } from '@/utils/recordWorkflow'

const terminal = new Set(['SUCCEEDED', 'FAILED', 'CANCELLED', 'STALE'])
const camelize = value => Array.isArray(value) ? value.map(camelize) : value && typeof value === 'object'
  ? Object.fromEntries(Object.entries(value).map(([key, child]) => [key.replace(/_([a-z])/g, (_, c) => c.toUpperCase()), camelize(child)]))
  : value

export const useActionsStore = defineStore('assistantActions', () => {
  const byId = ref({})
  const sessionIds = ref({})
  const busy = ref({})
  const recordErrors = ref({})
  const submittingRecords = ref({})
  let generation = 0
  const recordWorkflows = computed(() => Object.values(byId.value)
    .filter(card => isRecordWorkflow(card) && card.state !== 'CANCELLED')
    .sort((a, b) => String(b.created_at || b.createdAt || '').localeCompare(String(a.created_at || a.createdAt || ''))))

  async function loadRecordWorkflows({ isCurrent = () => true } = {}) {
    const started = generation
    const response = await listRecordWorkflows()
    if (started !== generation || !isCurrent()) return []
    ;(response.data || []).forEach(upsert)
    return response.data || []
  }
  function clear() { generation++; byId.value = {}; sessionIds.value = {}; busy.value = {}; recordErrors.value = {}; submittingRecords.value = {} }
  async function submitRecord(id, { isCurrent = () => true } = {}) {
    if (submittingRecords.value[id]) return
    const started = generation
    submittingRecords.value[id] = true
    delete recordErrors.value[id]
    try { return await confirm(id) }
    catch {
      if (started === generation && isCurrent() && !['SUCCEEDED', 'EXECUTING'].includes(byId.value[id]?.state)) {
        recordErrors.value[id] = '暂时无法确认保存结果。请刷新候选状态后重试。'
      }
      if (started === generation && ['SUCCEEDED', 'EXECUTING'].includes(byId.value[id]?.state)) return byId.value[id]
    }
    finally {
      const stillCurrent = () => started === generation && isCurrent()
      if (started === generation) delete submittingRecords.value[id]
      const recordId = byId.value[id]?.result?.recordId
      if (stillCurrent() && recordId != null) {
        useTodoStore().refreshAfterAction().catch(() => {})
      }
    }
  }

  function upsert(proposal) {
    if (!proposal?.id) return false
    proposal = { ...proposal, payload: camelize(proposal.payload), preview: camelize(proposal.preview), result: camelize(proposal.result), targetVersions: camelize(proposal.target_versions || proposal.targetVersions) }
    const current = byId.value[proposal.id]
    if (rejectStaleRecordAction(current, proposal)) return false
    byId.value[proposal.id] = { ...current, ...proposal }
    if (isRecordWorkflow(proposal)) {
      const notice = recordWorkflowNotice(current, byId.value[proposal.id])
      if (notice) useToastStore().show(notice.message, notice.kind, 5500)
    }
    const sessionId = proposal.source_session_id || proposal.sourceSessionId
    if (sessionId) {
      sessionIds.value[proposal.id] = sessionId
      const key = `session:${sessionId}`
      const ids = sessionIds.value[key] || []
      if (!ids.includes(proposal.id)) sessionIds.value = { ...sessionIds.value, [key]: [...ids, proposal.id] }
    }
    return true
  }

  async function loadForSession(sessionId, { isCurrent = () => true } = {}) {
    if (!sessionId) return []
    const started = generation
    const response = await listActions(sessionId)
    if (started !== generation || !isCurrent()) return []
    const list = Array.isArray(response.data) ? response.data : []
    const found = new Set()
    list.forEach(item => { upsert(item); found.add(item.id) })
    sessionIds.value = { ...sessionIds.value, [`session:${sessionId}`]: [...found] }
    return list
  }

  async function prepare(kind, payload, prepareKey) {
    const started = generation
    const response = await apiPrepareAction(kind, payload, prepareKey)
    if (started !== generation) return undefined
    upsert(response.data)
    return byId.value[response.data?.id] || response.data
  }

  function inSession(sessionId) {
    const ids = sessionIds.value[`session:${sessionId}`] || []
    return ids.map(id => byId.value[id]).filter(Boolean)
  }

  async function refresh(id, { isCurrent = () => true } = {}) {
    const started = generation
    const response = await getAction(id)
    if (started !== generation || !isCurrent()) return undefined
    upsert(response.data)
    return byId.value[id]
  }

  async function run(id, operation) {
    if (busy.value[id]) return byId.value[id]
    if (!byId.value[id]) return undefined
    const started = generation
    busy.value = { ...busy.value, [id]: true }
    try {
      const response = await operation(byId.value[id])
      if (started !== generation) return undefined
      upsert(response.data)
      return byId.value[id]
    } catch (error) {
      // Network failure or a stale-version conflict has an unknown outcome; server state wins.
      if (started === generation) {
        try { await refresh(id) } catch { /* keep last known state and expose the original error */ }
      }
      throw error
    } finally {
      if (started === generation) {
        const next = { ...busy.value }
        delete next[id]
        busy.value = next
      }
    }
  }

  function edit(id, payload) {
    return run(id, card => editAction(id, { expectedVersion: card.version, payload }))
  }
  function confirm(id) {
    return run(id, card => confirmAction(id, {
      expectedVersion: card.version,
      requestId: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`,
    }))
  }
  function cancel(id) {
    return run(id, card => cancelAction(id, { expectedVersion: card.version }))
  }

  function canEdit(card) {
    if (isRecordWorkflow(card)) return canEditRecordWorkflow(card)
    const preparationStatus = String(card?.preparation_status || card?.preparationStatus || card?.payload?.recordDraft?.preparationStatus || 'READY').toUpperCase()
    return card?.state === 'PENDING' && preparationStatus === 'READY'
  }
  function canConfirm(card) { return canEdit(card) }
  function canCancel(card) { return card?.state === 'PENDING' }

  return { byId, busy, recordErrors, submittingRecords, recordWorkflows, loadRecordWorkflows, clear, submitRecord, upsert, prepare, loadForSession, inSession, edit, confirm, cancel, refresh, canEdit, canConfirm, canCancel, terminal }
})
