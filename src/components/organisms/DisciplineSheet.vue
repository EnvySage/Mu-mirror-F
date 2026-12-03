<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import DetailSheet from './DetailSheet.vue'
import { createDisciplineItem, changeDisciplineItem, setDisciplineCompletion } from '@/api/discipline'
import { refreshDiscipline } from '@/composables/useDisciplineDay'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { shiftDay } from '@/utils/ledger'

const props = defineProps({
  open: Boolean, date: String, today: String, day: Object, loading: Boolean, error: String, editable: Boolean,
})
const emit = defineEmits(['close', 'reload'])
const auth = useAuthStore()
const toast = useToastStore()
const newTitle = ref('')
const repeat = ref('DAILY')
const selected = ref(null)
const title = ref('')
const scope = ref('FUTURE')
const operation = ref('RENAME')
const confirmReset = ref(false)
const saving = ref(false)
const editOperation = ref(null)
let generation = 0
const existing = computed(() => props.day?.items.find(item => item.id === selected.value?.id))
const resetNeeded = computed(() => operation.value === 'RENAME' && scope.value === 'TODAY' &&
  existing.value?.completed && title.value.trim() !== existing.value.title)
const tomorrow = computed(() => props.date ? shiftDay(props.date, 1) : '')

watch([() => props.open, () => props.date, () => props.editable, () => auth.token, () => auth.user?.id],
  () => {
    generation++
    saving.value = false
    selected.value = null
    newTitle.value = ''
    repeat.value = 'DAILY'
  }, { flush: 'sync' })

async function startEdit(item) {
  selected.value = item
  title.value = item.title
  operation.value = 'RENAME'
  scope.value = item.repeat === 'DAILY' ? 'FUTURE' : 'TODAY'
  confirmReset.value = false
  await nextTick()
  if (selected.value?.id === item.id) editOperation.value?.focus()
}

async function save(request, onSuccess = () => {}) {
  if (saving.value || !props.editable || props.loading) return
  const current = generation
  saving.value = true
  try {
    await request()
    if (current === generation) onSuccess()
    refreshDiscipline()
  } catch (failure) {
    if (current === generation) {
      if (failure.code === 409 || failure.code === 404) selected.value = null
      toast.error(failure.message || '保存失败，请重试')
      emit('reload')
    }
  } finally {
    if (current === generation) saving.value = false
  }
}

function add() {
  const value = newTitle.value.trim()
  if (!value) return
  save(() => createDisciplineItem({ title: value, repeat: repeat.value, date: props.date }), () => {
    newTitle.value = ''
    repeat.value = 'DAILY'
  })
}

function toggle(item) {
  save(() => setDisciplineCompletion(props.date, item.id, { completed: !item.completed, expectedVersion: item.version }))
}

function change() {
  const item = selected.value
  if (!item || (operation.value === 'RENAME' && !title.value.trim()) || (resetNeeded.value && !confirmReset.value)) return
  save(() => changeDisciplineItem(props.date, item.id, {
    operation: operation.value, scope: scope.value, title: title.value.trim(),
    expectedVersion: item.version, confirmReset: confirmReset.value,
  }), () => {
    if (scope.value === 'FUTURE') {
      toast.success(operation.value === 'REMOVE' ? '将从明天起停用' : '新标题将从明天起生效')
    }
    selected.value = null
  })
}
</script>

<template>
  <DetailSheet variant="checklist" :wide="date === today" :open="open" :title="date === today ? '今日自律' : '自律清单'"
    :subtitle="date" @close="emit('close')">
    <div class="discipline-sheet">
      <p v-if="loading && !day" role="status">正在读取清单…</p>
      <p v-if="error" role="alert">{{ error }} <button type="button" class="text-button" @click="emit('reload')">重试</button></p>
      <div v-if="day" class="discipline-workspace" :class="{ 'has-editor': editable }">
        <section class="discipline-current" aria-label="当前任务">
          <h3 v-if="editable">当前任务</h3>
          <div v-if="day.total || !editable" class="discipline-progress">
            <div class="discipline-progress-head">
              <p><strong>{{ day.completed }} / {{ day.total }}</strong> 已完成</p>
              <small v-if="!editable">历史只读</small>
            </div>
            <div v-if="day.total" class="discipline-track" role="progressbar" aria-label="自律完成进度"
              :aria-valuenow="day.completed" :aria-valuemax="day.total">
              <template v-if="day.total <= 10">
                <span v-for="step in day.total" :key="step" :class="{ 'is-filled': step <= day.completed }" />
              </template>
              <span v-else class="discipline-track-fill" :style="{ width: (day.completed / day.total * 100) + '%' }" />
            </div>
          </div>
          <p v-if="!day.total">{{ editable ? '今天还没有任务。' : '这一天没有自律任务。' }}</p>
          <ul v-if="day.items.length" class="discipline-list">
            <li v-for="item in day.items" :key="item.id" :class="{ 'is-selected': existing?.id === item.id }">
              <label class="discipline-item" :class="{ 'is-completed': item.completed }">
                <input type="checkbox" :checked="item.completed" :disabled="!editable || loading || saving"
                  @click.prevent="toggle(item)" />
                <span><span class="discipline-task-title">{{ item.title }}</span><small>{{ item.repeat === 'DAILY' ? '每天' : '仅当天' }}</small></span>
              </label>
              <button v-if="editable" type="button" class="discipline-edit-button" :disabled="saving || loading"
                :aria-label="'编辑 ' + item.title" :aria-current="existing?.id === item.id ? 'true' : undefined"
                @click="startEdit(item)">编辑</button>
            </li>
          </ul>
        </section>

        <section v-if="editable" class="discipline-editor" aria-label="任务修改区">
          <h3>{{ existing ? '编辑任务' : '新增任务' }}</h3>
          <form v-if="existing" class="discipline-form discipline-edit-form" @submit.prevent="change">
            <strong class="discipline-editor-title">{{ existing.title }}</strong>
            <div class="discipline-fields">
              <label>操作<select ref="editOperation" v-model="operation"><option value="RENAME">修改标题</option><option value="REMOVE">移除任务</option></select></label>
              <label v-if="existing.repeat === 'DAILY'">生效范围<select v-model="scope">
                <option value="FUTURE">从明天起</option><option value="TODAY">只改今天</option>
              </select></label>
            </div>
            <label v-if="operation === 'RENAME'">新标题<input v-model="title" maxlength="120" required /></label>
            <p v-if="scope === 'FUTURE'">自 {{ tomorrow }} 起{{ operation === 'REMOVE' ? '停止' : '使用新标题' }}，今天保留。</p>
            <p v-else-if="operation === 'REMOVE'">仅跳过 {{ date }}，该项从今天的总数移除。</p>
            <p v-else>新标题只在 {{ date }} 生效。</p>
            <label v-if="resetNeeded" class="discipline-ack">
              <input v-model="confirmReset" type="checkbox" /> 修改标题会清除本次勾选
            </label>
            <div class="discipline-fields">
              <button class="primary-button" type="submit" :disabled="saving || loading || (resetNeeded && !confirmReset)">保存修改</button>
              <button class="text-button" type="button" @click="selected = null">取消编辑</button>
            </div>
          </form>

          <form v-else class="discipline-form discipline-add-form" @submit.prevent="add">
            <label>任务标题<input v-model="newTitle" maxlength="120" required placeholder="例如 运动一小时" /></label>
            <div class="discipline-fields">
              <label>重复<select v-model="repeat"><option value="DAILY">每天</option><option value="ONCE">仅今天</option></select></label>
              <button class="primary-button" type="submit" :disabled="saving || loading || !newTitle.trim()">添加任务</button>
            </div>
          </form>
        </section>
      </div>
    </div>
  </DetailSheet>
</template>

<style scoped>
.discipline-sheet { --check-ink: #173252; --check-muted: #48617b; --check-accent: #164fd5; --check-track: #cfdded; display: grid; gap: 15px; color: var(--check-ink); }
.discipline-sheet p { margin: 0; color: var(--check-muted); font-size: 13px; }
.discipline-workspace, .discipline-current { display: grid; gap: 12px; min-width: 0; }
.discipline-workspace.has-editor { gap: 18px; }
.discipline-workspace h3 { margin: 0; font-size: 15px; font-weight: 800; }
.discipline-editor { min-width: 0; padding: 14px 15px 16px; background: #edf4fd; border-top: 2px solid #9dbbed; }
.discipline-editor h3 { margin-bottom: 11px; }
.discipline-editor-title { overflow-wrap: anywhere; }
.discipline-progress { display: grid; gap: 6px; padding-bottom: 3px; }
.discipline-progress-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.discipline-progress strong { margin-inline-end: 5px; font: italic 800 30px/1 var(--font-display); color: var(--check-ink); font-variant-numeric: tabular-nums; }
.discipline-progress small, .discipline-item small { color: var(--check-muted); font-size: 12px; }
.discipline-track { display: flex; gap: 4px; height: 7px; overflow: hidden; }
.discipline-track > span { flex: 1 1 0; clip-path: polygon(3px 0, 100% 0, calc(100% - 3px) 100%, 0 100%); background: var(--check-track); }
.discipline-track > .is-filled, .discipline-track > .discipline-track-fill { background: var(--check-accent); }
.discipline-track:has(.discipline-track-fill) { background: var(--check-track); }
.discipline-track > .discipline-track-fill { flex: 0 0 auto; clip-path: none; }
.discipline-list { display: grid; list-style: none; padding: 0; margin: 0; }
.discipline-list li { display: flex; align-items: center; gap: 9px; padding-inline: 5px; border-bottom: 1px solid #d6e1ee; }
.discipline-list .is-selected { background: #e3edfc; box-shadow: inset 2px 0 var(--check-accent); }
.discipline-item { display: flex; align-items: center; flex: 1; min-width: 0; min-height: 50px; gap: 11px; padding: 7px 2px; overflow-wrap: anywhere; }
.discipline-task-title { display: block; font-size: 14px; font-weight: 650; }
.discipline-item small { display: block; margin-top: 2px; }
.is-completed .discipline-task-title { color: var(--check-muted); text-decoration: line-through; text-decoration-thickness: 1px; }
.discipline-item input {
  appearance: none; display: grid; place-items: center; flex: none; width: 23px; height: 23px; margin: 0;
  border: 1.5px solid #6d88a5; border-radius: 50%; background: transparent;
}
.discipline-item input:checked { border-color: var(--check-accent); background: var(--check-accent); }
.discipline-item input:checked::after {
  content: ''; width: 10px; height: 6px; margin-top: -2px; border-left: 2px solid white; border-bottom: 2px solid white; transform: rotate(-45deg);
}
.discipline-item input:enabled, .discipline-item:has(input:enabled) { cursor: pointer; }
.discipline-edit-button, .text-button { min-height: 36px; padding: 5px 9px; border: 0; background: transparent; color: #315673; font-size: 13px; }
.discipline-edit-button:hover:not(:disabled) { background: #e4effc; }
.text-button { text-decoration: underline; text-underline-offset: 3px; }
.discipline-form { display: grid; gap: 11px; }
.discipline-add-form .discipline-fields { justify-content: space-between; }
.discipline-form label { display: grid; min-width: 0; gap: 3px; font-size: 12px; font-weight: 650; color: var(--check-muted); }
.discipline-form input:not([type=checkbox]), .discipline-form select {
  min-height: 36px; min-width: 0; width: 100%; padding: 5px 1px;
  border: 0; border-bottom: 1px solid #85a3c1; border-radius: 0; background: transparent; color: var(--check-ink); font-size: 14px;
}
.discipline-form input::placeholder { color: #586e89; }
.discipline-form .discipline-ack { display: flex; align-items: center; gap: 8px; }
.discipline-fields { display: flex; align-items: end; flex-wrap: wrap; gap: 9px 12px; }
.discipline-add-form select { min-width: 74px; }
.primary-button { min-height: 38px; padding: 7px 15px; border: 0; clip-path: polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%); background: var(--check-accent); color: #fff; font-size: 13px; font-weight: 750; }
.primary-button:hover:not(:disabled) { background: #0d3bac; }
.discipline-sheet :is(button,input,select):focus-visible { outline: 2px solid var(--check-accent); outline-offset: 2px; }
.discipline-sheet .primary-button:focus-visible { box-shadow: inset 0 0 0 2px var(--cyan); }
.discipline-sheet button:disabled { opacity: .6; }
@media(min-width:700px) {
  .discipline-workspace.has-editor { grid-template-columns: minmax(0, 1.45fr) minmax(230px, 1fr); align-items: start; gap: 24px; }
  .has-editor .discipline-list { max-height: min(52dvh, 430px); overflow-y: auto; scrollbar-width: thin; }
}
</style>
