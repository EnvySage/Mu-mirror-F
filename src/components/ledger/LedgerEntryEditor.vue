<script setup>
import { computed, ref } from 'vue'
import { createPrepareKey } from '@/api/actions'
import { appendLedgerFlows, createLedgerRecord, updateLedgerRecord } from '@/api/ledger'
import { flowPayload } from '@/utils/ledger'
import LedgerEntryFields from './LedgerEntryFields.vue'

const props = defineProps({
  mode: { type: String, default: 'create' },
  entry: { type: Object, default: null },
  initial: { type: Object, default: null },
  categories: { type: Array, default: () => [] },
})
const emit = defineEmits(['saved', 'close', 'category', 'busy'])

const requestId = createPrepareKey()
const fields = ref(null)
const saving = ref(false)
const fieldsBusy = ref(false)
const submitError = ref('')
const busy = computed(() => saving.value || fieldsBusy.value)

function onBusy(value) {
  fieldsBusy.value = value
  emit('busy', busy.value)
}

async function submit() {
  if (busy.value) return
  const invalid = fields.value?.validate?.() || ''
  if (invalid) { submitError.value = invalid; return }
  const values = fields.value?.values?.() || {}
  submitError.value = ''
  saving.value = true
  emit('busy', true)
  try {
    const input = {
      requestId,
      title: values.title || '',
      description: values.description || '',
      flows: (values.flows || []).map(flowPayload),
      diaryMode: values.keepDiary ? (values.diaryText ? 'AI' : 'TEMPLATE') : 'NONE',
      diaryText: values.keepDiary ? values.diaryText : '',
    }
    const result = props.mode === 'edit' ? await updateLedgerRecord(props.entry.id, input)
      : props.mode === 'append' ? await appendLedgerFlows(props.entry.id, { requestId, flows: input.flows })
      : await createLedgerRecord(input)
    emit('saved', result)
  } catch (e) { submitError.value = e.message || '账目未保存，请重试' }
  finally { saving.value = false; emit('busy', fieldsBusy.value) }
}
</script>

<template>
  <form class="ledger-editor" @submit.prevent="submit">
    <LedgerEntryFields ref="fields" :mode="mode" :entry="entry" :initial="initial"
      :categories="categories" :disabled="saving" @category="emit('category', $event)" @busy="onBusy" />
    <p v-if="submitError" class="ledger-form-error" role="alert">{{ submitError }}</p>
    <footer><button type="button" :disabled="busy" @click="emit('close')">取消</button><button class="ledger-submit" type="submit" :disabled="busy">{{ saving ? '保存中…' : '确认入账' }}</button></footer>
  </form>
</template>

<style scoped>
.ledger-editor{display:grid;gap:12px}
.ledger-form-error{font-size:13px;line-height:1.55;margin:0;color:#aa1f4e}
footer{position:sticky;bottom:0;z-index:2;display:flex;justify-content:flex-end;gap:9px;padding:14px 0 5px;border-top:1px dashed #a7bddc;background:#f8fbfff5;backdrop-filter:blur(8px)}
button{min-height:41px;padding:7px 13px;border:1px solid #b3c8e9;font-weight:700}
.ledger-submit{background:#0c44cb;color:white;border-color:#0c44cb;box-shadow:3px 3px 0 var(--cyan);transition:transform .2s,box-shadow .2s}
.ledger-submit:hover{transform:translateY(-2px);box-shadow:4px 5px 0 var(--cyan)}
button:disabled{opacity:.5}
</style>
