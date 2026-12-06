<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useUIStore } from '@/stores/ui'
import { useActionsStore } from '@/stores/actions'
import { useRecordsStore } from '@/stores/records'
import { useToastStore } from '@/stores/toast'
import DiaryEditor from '@/components/molecules/DiaryEditor.vue'
import DiaryMarkdown from '@/components/molecules/DiaryMarkdown.vue'
import RecordActionForm from './action-forms/RecordActionForm.vue'
import { recordDraftOf, recordWorkflowState, recordIdOf, recordConfirmationCopy, isRecordSaveOnlyFallback } from '@/utils/recordWorkflow'
import { useDialogFocus } from '@/composables/useDialogFocus'
import { createPrepareKey } from '@/api/actions'
const ui = useUIStore(), actions = useActionsStore(), records = useRecordsStore(), toast = useToastStore(), router = useRouter()
const root = ref(null), form = ref(null), dirty = ref(false), saving = ref(false), error = ref('')
const analysisNeeded = ref(false)
const imagesBusy = ref(false)
const card = computed(() => actions.byId[ui.selectedRecordActionId])
const state = computed(() => recordWorkflowState(card.value, actions.submittingRecords[card.value?.id], actions.recordErrors[card.value?.id]))
const draft = computed(() => recordDraftOf(card.value))
const sourceText = computed(() => draft.value.rawContent || card.value?.payload?.rawContent || '')
const canEdit = computed(() => card.value && actions.canEdit(card.value))
const saveOnly = computed(() => draft.value.mode === 'ONLY_SAVE' && canEdit.value)
const fallback = computed(() => saveOnly.value && isRecordSaveOnlyFallback(card.value))
const failed = computed(() => state.value.key === 'failed')
const reanalysis = computed(() => draft.value.preparationStatus === 'REANALYZING')
const failedReanalysis = computed(() => reanalysis.value && failed.value && card.value?.state === 'PENDING')
const editable = computed(() => (canEdit.value || failedReanalysis.value) && !actions.submittingRecords[card.value.id])
const sourceIsExisting = computed(() => card.value?.kind === 'record.organize')
const recovery = computed(() => saveOnly.value || (failed.value && !failedReanalysis.value))
const title = computed(() => recovery.value ? '审核日记' : (draft.value.segments?.find(s => s.title)?.title || '审核日记'))
const confirmationCopy = computed(() => recordConfirmationCopy(draft.value))
const confirmLabel = computed(() => {
  if (saving.value) return '保存中…'
  if (!saveOnly.value) return '确认保存'
  return sourceIsExisting.value ? '保留原记录' : '确认仅保存'
})
useDialogFocus(() => !!ui.selectedRecordActionId, root, '.review-workspace-back', close)
watch(() => ui.selectedRecordActionId, async id => {
  dirty.value = false; analysisNeeded.value = false; error.value = ''
  if (!id) return
  await refresh(id)
})
function showError(message) {
  error.value = message
  toast.show(message, 'error', 5500)
}
async function refresh(id = ui.selectedRecordActionId) {
  const current = () => ui.selectedRecordActionId === id
  try { await actions.refresh(id, { isCurrent: current }) }
  catch { if (current()) showError('暂时无法加载审核草稿。请检查连接后重试。') }
}
function close() {
  if (saving.value || imagesBusy.value) return
  if (dirty.value && !window.confirm('修改还没有保存。放弃修改并返回？')) return
  ui.selectedRecordActionId = null
}
async function saveImageChanges(content) {
  const action = card.value
  if (!action || !canEdit.value || saving.value || reanalysis.value) throw new Error('请等当前整理完成后再修改图片')
  const edited = await actions.edit(action.id, { diaryImageContent: content })
  if (!edited || edited.state !== 'PENDING' || edited.version <= action.version) throw new Error('图片未能保存，请重试')
}
async function submit(payload) {
  if (imagesBusy.value || saving.value || !canEdit.value || !editable.value || analysisNeeded.value) return
  saving.value = true; error.value = ''
  const id = card.value.id
  const keepingSource = card.value.kind === 'record.organize' && payload.recordDraft.mode === 'ONLY_SAVE'
  const current = () => ui.selectedRecordActionId === id
  try {
    const edited = await actions.edit(id, payload)
    if (!current()) return
    if (!edited || edited.state !== 'PENDING') throw new Error()
    dirty.value = false
    const confirmed = await actions.submitRecord(id, { isCurrent: current })
    if (!current()) return
    if (!['SUCCEEDED', 'EXECUTING'].includes(confirmed?.state)) throw new Error()
    if (confirmed.state === 'SUCCEEDED') ui.highlightRecordId = recordIdOf(confirmed) ?? null
    ui.selectedRecordActionId = null
    await router.push({ name: 'records' })
    if (confirmed.state === 'EXECUTING') {
      toast.info('已提交保存，记录列表会继续更新。')
    } else if (keepingSource) {
      toast.success('原记录已保留。')
    } else if (confirmed.result?.outcome?.includes('FALLBACK')) {
      toast.success('已保存原文。这次未加入记忆。')
    } else {
      const message = recordConfirmationCopy(payload.recordDraft).after
      toast.success(message.startsWith('已提交') ? '记录已保存。' : message)
    }
  } catch {
    if (current()) showError('暂时无法确认保存结果。请查看候选状态后重试。')
  }
  finally { saving.value = false }
}
async function reanalyze(segments) {
  if (imagesBusy.value || saving.value || !editable.value || !analysisNeeded.value) return
  const { id, version } = card.value
  const current = () => ui.selectedRecordActionId === id
  const accepted = () => {
    const latest = actions.byId[id]
    const updated = recordDraftOf(latest).segments || []
    return latest?.version > version && updated.length === segments.length &&
      updated.every((item, i) => item.text === segments[i].text && item.memoryEnabled === segments[i].memoryEnabled &&
        item.embeddingEnabled === segments[i].embeddingEnabled)
  }
  saving.value = true; error.value = ''
  try {
    await actions.edit(id, { reanalyzeSegments: segments })
    if (current() && !accepted()) showError('暂时无法提交重新分析，请重试。')
  } catch {
    if (current() && !accepted()) showError('暂时无法提交重新分析，当前编辑仍在，可重试。')
  } finally {
    if (current() && accepted()) dirty.value = false
    saving.value = false
  }
}
async function discard() {
  if (!card.value || saving.value || imagesBusy.value || !window.confirm('放弃这次整理？这份候选不会保存为新记录。')) return
  saving.value = true
  const id = card.value.id
  try {
    const cancelled = await actions.cancel(id)
    if (ui.selectedRecordActionId !== id) return
    if (cancelled?.state !== 'CANCELLED') throw new Error()
    dirty.value = false
    ui.selectedRecordActionId = null
  } catch {
    if (ui.selectedRecordActionId === id) showError('暂时无法确认是否已放弃。请刷新候选状态。')
  }
  finally { saving.value = false }
}
async function retry() {
  if (!card.value || saving.value) return
  if (dirty.value && !window.confirm('重新整理会从原文开始，要继续吗？')) return
  const previous = card.value
  const id = previous.id
  const current = () => ui.selectedRecordActionId === id
  const text = sourceText.value
  saving.value = true; error.value = ''
  try {
    const payload = { ...previous.payload, mode: 'AI_ASSISTED', rawContent: text }
    delete payload.recordDraft
    delete payload.todoResolutions
    const next = await actions.prepare(previous.kind, payload, createPrepareKey())
    if (!current()) return
    if (!next?.id) throw new Error()
    if (previous.state === 'PENDING') {
      try { await actions.cancel(id) }
      catch { if (current()) toast.warning('旧候选仍在列表，可手动放弃。') }
    }
    if (current()) ui.selectedRecordActionId = next.id
    toast.info('已重新提交整理。')
  } catch {
    if (current()) showError('暂时无法重新提交。原文仍在当前候选。')
  } finally { saving.value = false }
}
async function openSaved() {
  const id = recordIdOf(card.value)
  if (id == null) return
  const candidate = card.value.id
  try {
    await records.fetchRecord(id)
    if (ui.selectedRecordActionId !== candidate) return
    ui.selectedRecordActionId = null; ui.selectedRecordId = id; ui.showDetail = true
  } catch {
    if (ui.selectedRecordActionId === candidate) showError('暂时无法打开已保存的记录，请稍后重试。')
  }
}
</script>
<template>
  <Teleport to="body"><Transition name="review-workspace"><section v-if="ui.selectedRecordActionId" ref="root" class="review-workspace" :class="{ 'review-workspace--recovery': recovery }" role="dialog" aria-modal="true" aria-labelledby="record-review-heading" tabindex="-1">
    <header class="review-workspace-toolbar">
      <button class="review-workspace-back" :disabled="saving || imagesBusy" @click="close">
        <span aria-hidden="true">‹</span> 返回
      </button>
      <div class="review-workspace-heading">
        <h1 id="record-review-heading">{{ title }}</h1>
        <small v-if="card && !recovery">{{ state.label }}</small>
      </div>
      <div class="workspace-toolbar-actions">
        <button v-if="card?.state === 'PENDING'" type="button" class="workspace-discard" :disabled="saving || imagesBusy" @click="discard">
          <span aria-hidden="true">×</span> 放弃整理
        </button>
        <button v-if="fallback || (failed && !reanalysis)" type="button" class="workspace-retry" :class="{ 'workspace-retry--primary': failed }" :disabled="saving || imagesBusy" @click="retry">重新整理</button>
        <button v-if="editable || saveOnly" type="button" class="workspace-submit" :disabled="saving || imagesBusy || !editable || analysisNeeded || failedReanalysis" @click="form?.submit()">
          {{ confirmLabel }}
        </button>
      </div>
    </header>
    <div class="review-workspace-scroll">
      <div class="review-workspace-body">
        <div v-if="error" class="workspace-error" role="alert">{{ error }}<button v-if="!card" @click="refresh()">重试加载</button></div>
        <template v-if="card">
          <section v-if="recovery" class="workspace-recovery">
            <header class="workspace-recovery-status" :class="{ 'workspace-recovery-status--incomplete': fallback || failed }" role="status">
              <h2>{{ fallback || failed ? '整理未完成' : '仅保存原文' }}</h2>
              <p v-if="fallback">{{ sourceIsExisting ? '可重新整理，或保留已有记录。' : '可重新整理，或直接保存下方正文。' }}</p>
              <p v-else-if="failed && sourceText">可从本次原始输入重新整理。</p>
            </header>
            <section class="workspace-original-sheet" aria-labelledby="review-original-heading">
              <h3 id="review-original-heading">原始正文</h3>
              <DiaryEditor v-if="saveOnly && !sourceIsExisting" :key="card.id" :model-value="sourceText" :disabled="saving" :persist-images="saveImageChanges" image-only @busy="imagesBusy = $event" />
              <DiaryMarkdown v-else-if="sourceText" :source="sourceText" images />
              <p v-else class="workspace-source-unavailable">当前候选未返回原始正文。</p>
            </section>
            <p v-if="saveOnly" class="workspace-recovery-note">{{ sourceIsExisting ? '保留原记录时，正文保持原样，也不会新增记录。' : confirmationCopy.before }}</p>
            <RecordActionForm v-if="saveOnly" ref="form" :proposal="card" submit-only @save="submit" />
          </section>
          <div v-else-if="editable" class="workspace-paper">
            <fieldset :disabled="saving || imagesBusy" class="workspace-fields">
              <RecordActionForm ref="form" :proposal="card" :locked="dirty || saving" :persist-images="saveImageChanges" expanded hide-actions
                @image-busy="imagesBusy = $event" @dirty="dirty = true" @analysis-needed="analysisNeeded = $event" @reanalyze="reanalyze" @save="submit" @cancel="close" />
            </fieldset>
            <footer class="workspace-foot"><p class="workspace-state">{{ confirmationCopy.before }}</p></footer>
          </div>
          <section v-else class="workspace-progress">
            <span v-if="state.moving" class="workspace-kinetic" aria-hidden="true"><i/></span>
            <h2>{{ reanalysis && state.moving ? '正在按当前分段重新分析' : state.label }}</h2>
            <p>{{ reanalysis && state.moving ? '当前编辑已保存为候选，分析完成后可以继续审核。' : state.hint }}</p>
            <DiaryMarkdown :source="reanalysis ? draft.finalContent : sourceText" :images="!reanalysis" />
            <button v-if="card.state === 'SUCCEEDED'" class="workspace-submit" @click="openSaved">打开已保存记录</button>
            <button v-else class="workspace-progress-back" @click="close">返回列表</button>
          </section>
        </template>
        <p v-else-if="!error" role="status">正在找回你的记录…</p>
      </div>
    </div>
  </section></Transition></Teleport>
</template>
<style scoped src="@/assets/styles/record-workspace.css"></style>
