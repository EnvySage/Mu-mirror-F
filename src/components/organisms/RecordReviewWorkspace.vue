<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useUIStore } from '@/stores/ui'
import { useActionsStore } from '@/stores/actions'
import { useRecordsStore } from '@/stores/records'
import { useToastStore } from '@/stores/toast'
import RecordActionForm from './action-forms/RecordActionForm.vue'
import { recordDraftOf, recordWorkflowState, recordIdOf, recordConfirmationCopy } from '@/utils/recordWorkflow'
import { useDialogFocus } from '@/composables/useDialogFocus'
import { indexPolicyVersionOf } from '@/utils/recordIndexing'
const ui = useUIStore(), actions = useActionsStore(), records = useRecordsStore(), toast = useToastStore(), router = useRouter()
const root = ref(null), form = ref(null), dirty = ref(false), saving = ref(false), error = ref('')
const card = computed(() => actions.byId[ui.selectedRecordActionId])
const state = computed(() => recordWorkflowState(card.value, actions.submittingRecords[card.value?.id], actions.recordErrors[card.value?.id]))
const title = computed(() => recordDraftOf(card.value).segments?.find(s => s.title)?.title || '审核日记')
const editable = computed(() => card.value && actions.canEdit(card.value) && !actions.submittingRecords[card.value.id])
const confirmationCopy = computed(() => recordConfirmationCopy(recordDraftOf(card.value)))
useDialogFocus(() => !!ui.selectedRecordActionId, root, '.review-workspace-back', close)
watch(() => ui.selectedRecordActionId, async id => {
  dirty.value = false; error.value = ''
  if (!id) return
  try { await actions.refresh(id) } catch (e) { error.value = e.message }
})
function close() {
  if (saving.value) return
  if (dirty.value && !window.confirm('修改还没有保存。放弃修改并返回？')) return
  ui.selectedRecordActionId = null
}
async function submit(payload) {
  if (saving.value || !editable.value) return
  saving.value = true; error.value = ''
  const id = card.value.id
  const selective = indexPolicyVersionOf(payload.recordDraft) === 1
  try {
    await actions.edit(id, payload)
    dirty.value = false
    if (selective) {
      const confirmed = await actions.submitRecord(id)
      if (confirmed?.state !== 'SUCCEEDED') throw new Error(actions.recordErrors[id] || '保存结果尚未确认，请稍后查看。')
    } else actions.submitRecord(id)
    ui.selectedRecordActionId = null
    await router.push({ name: 'records' })
    toast.info(recordConfirmationCopy(payload.recordDraft).after)
  } catch (e) { error.value = e.message }
  finally { saving.value = false }
}
async function discard() {
  if (!card.value || saving.value || !window.confirm('放弃这次整理？这份候选不会保存为新记录。')) return
  saving.value = true
  try { await actions.cancel(card.value.id); dirty.value = false; ui.selectedRecordActionId = null }
  catch (e) { error.value = e.message }
  finally { saving.value = false }
}
async function retry() {
  saving.value = true; error.value = ''
  try {
    const payload = { ...card.value.payload }; delete payload.recordDraft
    const next = await actions.prepare(card.value.kind, payload, crypto.randomUUID())
    if (card.value.state === 'PENDING') await actions.cancel(card.value.id)
    ui.selectedRecordActionId = next.id
  } catch (e) { error.value = e.message } finally { saving.value = false }
}
async function openSaved() {
  const id = recordIdOf(card.value)
  if (id == null) return
  await records.fetchRecord(id)
  ui.selectedRecordActionId = null; ui.selectedRecordId = id; ui.showDetail = true
}
</script>
<template>
  <Teleport to="body"><Transition name="review-workspace"><section v-if="ui.selectedRecordActionId" ref="root" class="review-workspace" role="dialog" aria-modal="true" aria-labelledby="record-review-heading" tabindex="-1">
    <header class="review-workspace-toolbar">
      <button class="review-workspace-back" :disabled="saving" @click="close">
        <span aria-hidden="true">‹</span> 返回
      </button>
      <div class="review-workspace-heading">
        <h1 id="record-review-heading">{{ title }}</h1>
        <small v-if="card">{{ state.label }}</small>
      </div>
      <div class="workspace-toolbar-actions">
        <button v-if="card?.state === 'PENDING'" type="button" class="workspace-discard" :disabled="saving" @click="discard">
          <span aria-hidden="true">×</span> 放弃整理
        </button>
        <button v-if="editable" type="button" class="workspace-submit" :disabled="saving" @click="form?.submit()">
          {{ saving ? '保存中…' : recordDraftOf(card).mode === 'ONLY_SAVE' ? '确认仅保存' : '确认保存' }}
        </button>
      </div>
    </header>
    <div class="review-workspace-scroll">
      <div class="review-workspace-body">
        <div v-if="error" class="workspace-error" role="alert">{{ error }}<button v-if="!card" @click="actions.refresh(ui.selectedRecordActionId).catch(e => error=e.message)">重试加载</button></div>
        <template v-if="card">
          <div v-if="editable" class="workspace-paper">
            <fieldset :disabled="saving" class="workspace-fields">
              <RecordActionForm ref="form" :proposal="card" expanded hide-actions @dirty="dirty=true" @save="submit" @cancel="close" />
            </fieldset>
            <footer class="workspace-foot"><p class="workspace-state">{{ confirmationCopy.before }}</p></footer>
          </div>
          <section v-else class="workspace-progress">
            <span v-if="state.moving" class="workspace-kinetic" aria-hidden="true"><i/></span>
            <h2>{{ state.label }}</h2>
            <p>{{ state.hint }}</p>
            <pre>{{ recordDraftOf(card).rawContent }}</pre>
            <button v-if="card.state === 'SUCCEEDED'" class="workspace-submit" @click="openSaved">打开已保存记录</button>
            <button v-else-if="state.key === 'failed'" class="workspace-submit" :disabled="saving" @click="retry">重新整理</button>
            <button v-else class="workspace-progress-back" @click="close">返回列表</button>
          </section>
        </template>
        <p v-else-if="!error" role="status">正在找回你的记录…</p>
      </div>
    </div>
  </section></Transition></Teleport>
</template>
<style scoped src="@/assets/styles/record-workspace.css"></style>
