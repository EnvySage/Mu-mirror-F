<script setup>
import { ref, computed } from 'vue'
import { useTodoStore } from '@/stores/todo'
import { TASK_STATUSES, taskStatusMap } from '@/constants/tags'
const props = defineProps({ suggestions: { type: Array, default: () => [] }, resolutions: { type: Array, default: () => [] } })
const emit = defineEmits(['change'])
const todos = useTodoStore(), picker = ref(false), query = ref('')
const options = computed(() => todos.registry.filter(todo => !props.resolutions.some(r => String(r.todoId) === String(todo.id)) && todo.title?.includes(query.value)))
function add(todo, status) {
  const id = todo.todoId ?? todo.id
  emit('change', [...props.resolutions.filter(r => String(r.todoId) !== String(id)), { todoId: id, title: todo.title, action: 'confirmed', status: status || todo.current_status || todo.currentStatus || 'not_started' }])
  picker.value = false
}
function update(index, status) { emit('change', props.resolutions.map((r, i) => i === index ? { ...r, status } : r)) }
</script>
<template>
  <section class="record-todo-links"><header><div><h3>关联已有待办</h3><p>确认保存后更新待办状态。</p></div><button type="button" @click="picker=!picker; todos.fetchRegistry(true)">＋ 手动关联待办</button></header>
    <div v-for="item in suggestions.filter(s => !resolutions.some(r => String(r.todoId) === String(s.todoId)))" :key="item.todoId" class="todo-match"><span class="match-mark">AI 发现关联</span><strong>{{ item.title }}</strong><p>{{ taskStatusMap[item.currentStatus] || '未开始' }} → 建议{{ taskStatusMap[item.suggestedStatus] || '进行中' }}</p><button type="button" @click="add(item,item.suggestedStatus)">采纳关联与状态建议</button><small>不采纳就不会修改这件待办。</small></div>
    <div v-if="picker" class="todo-link-picker"><input v-model="query" aria-label="搜索已有待办" placeholder="搜索待办标题"><p v-if="todos.registryLoading" role="status">正在加载…</p><p v-else-if="todos.error" role="alert">{{ todos.error }}<button type="button" @click="todos.fetchRegistry(true)">重试</button></p><button v-for="todo in options" :key="todo.id" type="button" @click="add(todo)">{{ todo.title }} <small>{{ taskStatusMap[todo.current_status || todo.currentStatus] }}</small></button><p v-if="!todos.registryLoading && !options.length">没有可关联的待办。</p></div>
    <article v-for="(item,index) in resolutions" :key="item.todoId || item.suggestionId" class="todo-linked"><strong>{{ item.title || item.todoTitle || '关联待办' }}</strong><label>保存后状态<select :value="item.status" @change="update(index,$event.target.value)"><option v-for="state in TASK_STATUSES" :key="state.key" :value="state.key">{{ state.label }}</option></select></label><button type="button" @click="emit('change',resolutions.filter((_,i)=>i!==index))">移除关联</button></article>
  </section>
</template>
<style scoped>
.record-todo-links { min-width: 0; }
.record-todo-links header { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 5px 14px; }
.record-todo-links h3 { margin: 0 0 4px; font-size: 16px; }
.record-todo-links p { margin: 0; font-size: 12px; line-height: 1.55; color: #3e5871; }
.record-todo-links button { min-height: 38px; padding: 4px 0; border: 0; background: transparent; color: #005b86; font: inherit; font-size: 12px; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.todo-match, .todo-linked, .todo-link-picker { margin-top: 9px; padding: 8px 0 0; border-top: 1px solid var(--review-line, #a5b9cd); overflow-wrap: anywhere; }
.match-mark { display: block; margin-bottom: 3px; color: #005b86; font-size: 11px; font-weight: 700; }
.todo-match small { display: block; color: #3e5871; font-size: 11px; }
.todo-link-picker { display: grid; gap: 5px; }
.todo-link-picker input, .todo-linked select { min-width: 0; max-width: 100%; padding: 6px 2px; border: 0; border-bottom: 1px solid var(--review-line, #a5b9cd); background: transparent; color: inherit; font: inherit; }
.todo-link-picker button { text-align: left; }
.todo-linked { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; }
.todo-linked strong { flex: 1; min-width: 100px; }
.todo-linked label { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px; font-size: 12px; }
.todo-linked button { color: #854156; }
.record-todo-links :is(button, input, select):focus-visible { outline: 2px solid #2479b1; outline-offset: 2px; }
</style>
