<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { uploadVaultItem } from '@/api/vault'
import { addLedgerCategory, getLedgerRecord, getLedgerRecords, recognizeLedgerEvidence } from '@/api/ledger'
import { makeFlow, shanghaiToday, shiftDay } from '@/utils/ledger'
import LedgerFlowFields from './LedgerFlowFields.vue'

const props = defineProps({
  mode: { type: String, default: 'create' },
  entry: { type: Object, default: null },
  initial: { type: Object, default: null },
  categories: { type: Array, default: () => [] },
  disabled: Boolean,
})
const emit = defineEmits(['category', 'busy'])

const today = shanghaiToday()
const title = ref(props.initial?.title ?? props.entry?.title ?? '')
const description = ref(props.initial?.description ?? props.entry?.description ?? '')
const recordId = ref(props.initial?.recordId ?? '')
const linkExisting = ref(!!recordId.value)
const initialFlows = props.initial?.flows?.length ? props.initial.flows
  : props.mode === 'edit' ? props.entry.flows.filter(flow => flow.occurred_on === today)
  : props.mode === 'append' ? [{ kind: 'RECOVERY', categoryId: props.entry?.flows.find(flow => flow.kind === 'EXPENSE')?.category_id }]
  : [{}]
const flows = ref(initialFlows.map(flow => makeFlow(flow, today)))
const keepDiary = ref(false)
const diaryText = ref('')
const error = ref('')
const receiptNotice = ref('')
const categoryName = ref('')
const recognizing = ref(false)
const categorySaving = ref(false)
const candidates = ref([])
const target = ref(null)
let targetGeneration = 0

const busy = computed(() => props.disabled || recognizing.value || categorySaving.value)
watch(busy, value => emit('busy', value), { flush: 'sync' })
const relatedExpenses = computed(() => (props.entry?.flows || []).filter(flow => flow.kind === 'EXPENSE'))
const editTitle = computed(() => props.mode !== 'append' && (props.mode === 'create' || props.entry?.record_date === today))

function addFlow() { flows.value.push(makeFlow({ kind: 'EXPENSE' }, today)) }

async function addCategory() {
  if (!categoryName.value.trim() || busy.value) return
  categorySaving.value = true; error.value = ''
  try {
    const category = await addLedgerCategory(categoryName.value.trim())
    emit('category', category)
    if (flows.value.length === 1) flows.value[0].categoryId = category.id
    categoryName.value = ''
  } catch (e) { error.value = e.message || '创建分类失败' }
  finally { categorySaving.value = false }
}

async function loadCandidates() {
  if (!linkExisting.value) { recordId.value = ''; return }
  if (candidates.value.length) return
  try {
    const day = shanghaiToday()
    candidates.value = await getLedgerRecords({ start: shiftDay(day, -89), end: day, limit: 80 }) || []
  } catch (e) { error.value = e.message || '无法查找近期账目' }
}
watch(recordId, async id => {
  const token = ++targetGeneration
  target.value = null
  if (!id) return
  try {
    const entry = await getLedgerRecord(id)
    if (token === targetGeneration) target.value = entry
  } catch (e) { if (token === targetGeneration) error.value = e.message || '无法打开关联账目' }
}, { immediate: true })

async function readReceipt(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file || busy.value) return
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { error.value = '请选择 PNG、JPG 或 WebP 图片'; return }
  if (file.size > 8 * 1024 * 1024) { error.value = '凭证图片须小于 8 MB'; return }
  const filled = flows.value.some(flow => flow.amount || flow.note || flow.evidenceId)
  if (filled && !window.confirm('识别结果会替换目前填写的流水。继续？')) return
  recognizing.value = true; error.value = ''; receiptNotice.value = ''
  try {
    const uploaded = await uploadVaultItem(file)
    const vaultId = uploaded.data?.id
    if (!vaultId) throw new Error('凭证上传后没有返回编号')
    flows.value[0].evidenceId = vaultId
    const result = await recognizeLedgerEvidence(vaultId)
    const rows = result?.draft?.flows
    if (result.status !== 'NOT_BILL' && Array.isArray(rows) && rows.length) {
      flows.value = rows.map(flow => makeFlow({ ...flow, evidenceId: vaultId }, today))
      if (editTitle.value) {
        title.value ||= result.draft.title || ''
        description.value ||= result.draft.description || ''
      }
    }
    receiptNotice.value = result.message || (result.status === 'NOT_BILL' ? '图片不像支付凭证，可手动填写。' : '请核对识别出来的金额、日期和分类。')
  } catch (e) {
    receiptNotice.value = '图片识别未完成，可继续手动填写。'
    error.value = e.message || '无法读取截图'
  } finally { recognizing.value = false }
}

function validate() {
  if (!flows.value.length) return '至少填写一笔流水。'
  if (linkExisting.value && !recordId.value) return '请选择要追加的账目。'
  return ''
}

function values() {
  return {
    title: title.value.trim(),
    description: description.value.trim(),
    recordId: linkExisting.value ? recordId.value : null,
    linkExisting: linkExisting.value,
    flows: flows.value,
    keepDiary: keepDiary.value,
    diaryText: keepDiary.value ? diaryText.value.trim() : '',
  }
}

defineExpose({ validate, values, error })
onMounted(loadCandidates)
</script>

<template>
  <div class="ledger-entry-fields">
    <label v-if="mode !== 'append'" class="action-append"><input v-model="linkExisting" type="checkbox" :disabled="busy" @change="loadCandidates" />追加到已有账目</label>
    <label v-if="linkExisting">已有账目
      <select v-model="recordId" :disabled="busy">
        <option value="">选择一条近期账目</option>
        <option v-if="target && !candidates.some(entry => entry.id === target.id)" :value="target.id">{{ target.title }}</option>
        <option v-for="entry in candidates" :key="entry.id" :value="entry.id">{{ entry.record_date }} · {{ entry.title }}</option>
      </select>
    </label>
    <template v-else-if="editTitle">
      <label>账目名称<input v-model="title" maxlength="100" placeholder="例如：和朋友吃晚餐" :disabled="busy" /></label>
      <label>记账描述<input v-model="description" maxlength="500" placeholder="选填，留下这笔钱的来由" :disabled="busy" /></label>
    </template>
    <p v-else class="ledger-entry-info">{{ entry?.title }} · 仅操作当天流水</p>
    <p v-if="mode !== 'create' && entry?.diary_ids?.length" class="ledger-entry-info">
      这条账目已关联日记。保存后会更新自动生成的随记，并保留手写正文。
    </p>
    <label v-if="mode !== 'edit'" class="ledger-upload">
      <span>{{ recognizing ? '正在阅读支付截图…' : '上传支付截图，帮我填一笔' }}</span>
      <input type="file" accept="image/png,image/jpeg,image/webp" :disabled="busy" @change="readReceipt" />
    </label>
    <p v-if="receiptNotice" class="ledger-entry-info" role="status">{{ receiptNotice }}</p>
    <LedgerFlowFields :flows="flows" :categories="categories" :related-expenses="relatedExpenses" :disabled="busy" @add="addFlow" @remove="flows.splice($event, 1)" />
    <details class="ledger-category">
      <summary>自定义分类</summary>
      <div><input v-model="categoryName" aria-label="分类名称" maxlength="30" :disabled="busy" @keydown.enter.prevent="addCategory" /><button type="button" :disabled="busy || !categoryName.trim()" @click="addCategory">添加分类</button></div>
    </details>
    <template v-if="mode === 'create'">
      <label class="ledger-diary-check"><input v-model="keepDiary" type="checkbox" :disabled="busy" />顺便写日记</label>
      <label v-if="keepDiary">日记正文
        <textarea v-model="diaryText" maxlength="500" rows="3" placeholder="留空按账目生成随记；写下正文，AI 会帮你整合。" :disabled="busy" />
      </label>
    </template>
    <p v-if="error" class="ledger-entry-error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.ledger-entry-fields{display:grid;gap:12px}
.ledger-entry-fields label{display:grid;gap:5px;font-size:13px;font-weight:700;color:#294874}
.ledger-entry-fields>.action-append,.ledger-entry-fields .ledger-diary-check{display:flex;align-items:center;gap:8px;min-height:40px}
.ledger-entry-fields :is(input:not([type=checkbox]),select,textarea){min-height:42px;width:100%;border:0;border-bottom:1px solid #9fb8dc;border-radius:0;padding:9px 10px;background:#edf3ff;color:var(--night);font:inherit;font-size:14px;transition:background .15s,border-color .15s}
.ledger-entry-fields :is(input:not([type=checkbox]),select,textarea):focus{background:#e2faff;outline:2px solid var(--electric);outline-offset:1px}
.ledger-entry-fields textarea{resize:vertical}
.ledger-entry-fields .ledger-upload{position:relative;display:flex;align-items:center;min-height:47px;padding:10px 14px;background:#dcf8ff;border:1px dashed #5b8eb9;color:#1647a5;cursor:pointer;box-shadow:3px 3px 0 #c2d9f6}
.ledger-upload input{position:absolute;inset:0;opacity:0;cursor:pointer}
.ledger-upload:focus-within{outline:2px solid var(--electric);outline-offset:2px}
.ledger-entry-info,.ledger-entry-error{font-size:13px;line-height:1.55;margin:0}
.ledger-entry-error{color:#aa1f4e}
.ledger-category{font-size:13px;color:#254e96}
.ledger-category summary{cursor:pointer;padding:7px 0}
.ledger-category>div{display:grid;grid-template-columns:1fr auto;gap:8px}
</style>
