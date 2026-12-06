<script setup>
import { computed, onMounted, ref } from 'vue'
import { getLedgerCategories } from '@/api/ledger'
import { flowPayload, makeFlow } from '@/utils/ledger'
import LedgerDialog from './LedgerDialog.vue'
import LedgerEntryFields from './LedgerEntryFields.vue'

const props = defineProps({ proposal: { type: Object, required: true }, busy: Boolean })
const emit = defineEmits(['save', 'confirm', 'cancel'])

const draft = props.proposal.payload || {}
const fields = ref(null)
const categories = ref([])
const loading = ref(true)
const error = ref('')
const fieldsBusy = ref(false)
const dialogBusy = computed(() => props.busy || fieldsBusy.value)
const initial = {
  title: draft.title || '',
  description: draft.description || '',
  recordId: draft.recordId || draft.record_id || '',
  flows: (draft.flows?.length ? draft.flows : [{}]).map(flow => makeFlow(flow)),
}

onMounted(async () => {
  try { categories.value = await getLedgerCategories() || [] }
  catch (e) { error.value = e.message || '无法读取分类' }
  finally { loading.value = false }
})

function onCategory(category) {
  if (category && !categories.value.some(item => item.id === category.id)) categories.value.push(category)
}

function payload() {
  const values = fields.value?.values?.() || {}
  return {
    ...draft,
    title: values.title || '',
    description: values.description || '',
    recordId: values.recordId || null,
    diaryMode: values.keepDiary ? (values.diaryText ? 'AI' : 'TEMPLATE') : 'NONE',
    diaryText: values.keepDiary ? values.diaryText : '',
    flows: (values.flows || []).map(flowPayload),
  }
}

function submit() {
  if (props.busy) return
  const invalid = fields.value?.validate?.() || ''
  if (invalid) { error.value = invalid; return }
  const values = fields.value?.values?.() || {}
  error.value = ''
  emit('save', payload())
}

function confirm() {
  if (props.busy) return
  const invalid = fields.value?.validate?.() || ''
  if (invalid) { error.value = invalid; return }
  error.value = ''
  emit('confirm', payload())
}
</script>

<template>
  <LedgerDialog :open="true" title="修改记账候选" :busy="dialogBusy" @close="emit('cancel')">
    <div class="ledger-action-editor">
      <LedgerEntryFields ref="fields" mode="create" :initial="initial" :categories="categories"
        :disabled="props.busy || loading" @category="onCategory" @busy="fieldsBusy = $event" />
      <p v-if="error" class="ledger-action-error" role="alert">{{ error }}</p>
      <footer>
        <button type="button" :disabled="dialogBusy" @click="emit('cancel')">取消修改</button>
        <button type="button" :disabled="dialogBusy || loading" @click="submit">保存候选</button>
        <button type="button" class="ledger-action-submit" :disabled="dialogBusy || loading" @click="confirm">{{ props.busy ? '处理中…' : '确认入账' }}</button>
      </footer>
    </div>
  </LedgerDialog>
</template>

<style scoped>
.ledger-action-editor{display:grid;gap:12px;padding-top:2px}
.ledger-action-error{margin:0;font-size:13px;color:#a91d53}
footer{position:sticky;bottom:0;z-index:2;display:flex;justify-content:flex-end;gap:9px;padding:13px 0 4px;border-top:1px dashed #a7bddc;background:#f8fbfff5;backdrop-filter:blur(8px)}
footer button{min-height:40px;padding:7px 13px;border:1px solid #b3c8e9;font-weight:700}
.ledger-action-submit{background:#0c44cb;color:#fff;border-color:#0c44cb;box-shadow:3px 3px 0 var(--cyan)}
footer button:disabled{opacity:.5}
</style>
