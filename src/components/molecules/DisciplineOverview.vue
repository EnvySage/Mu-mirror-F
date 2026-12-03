<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { setDisciplineCompletion } from '@/api/discipline'
import { refreshDiscipline } from '@/composables/useDisciplineDay'
import { useToastStore } from '@/stores/toast'
import { disciplineLink } from '@/utils/discipline'

const props = defineProps({
  date: { type: String, required: true },
  day: Object,
  isToday: Boolean,
  editable: Boolean,
  loading: Boolean,
  error: String,
})
const emit = defineEmits(['reload'])
const toast = useToastStore()
const saving = ref(false)
onBeforeUnmount(() => { saving.value = false })

async function toggle(item) {
  if (!props.editable || props.loading || saving.value) return
  saving.value = true
  try {
    await setDisciplineCompletion(props.date, item.id, { completed: !item.completed, expectedVersion: item.version })
    refreshDiscipline()
  } catch (failure) {
    if (saving.value) {
      toast.error(failure.message || '自律任务更新失败，请重试')
      emit('reload')
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="records-discipline" :aria-label="isToday ? '今日自律' : '当天自律'">
    <header class="discipline-overview-head">
      <h3>{{ isToday ? '今日自律' : date.slice(5) + ' 自律' }}</h3>
      <span v-if="day?.total" class="discipline-overview-count" aria-live="polite">{{ day.completed }}/{{ day.total }}</span>
      <RouterLink :to="disciplineLink(date)">{{ isToday ? '管理' : '查看清单' }}</RouterLink>
    </header>
    <p v-if="error" class="discipline-overview-note" role="alert">
      {{ error }} <button type="button" @click="emit('reload')">重试</button>
    </p>
    <p v-else-if="loading && !day" class="discipline-overview-note" role="status">正在读取清单…</p>
    <p v-else-if="day && !day.total" class="discipline-overview-note">今天还没有任务</p>
    <ul v-if="day?.total" class="discipline-overview-list">
      <li v-for="item in day.items" :key="item.id">
        <label :class="{ 'is-completed': item.completed }">
          <input type="checkbox" :checked="item.completed" :disabled="!editable || loading || saving"
            @click.prevent="toggle(item)" />
          <span class="discipline-overview-task">{{ item.title }}</span>
          <small>{{ item.repeat === 'DAILY' ? '每天' : '仅当天' }}</small>
        </label>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.records-discipline { border-top: 1px solid #829fca57; padding-top: 12px; color: #f4f8ff; }
.discipline-overview-head { display: flex; align-items: baseline; gap: 9px; min-height: 27px; }
.discipline-overview-head h3 { margin: 0; font-size: 14px; font-weight: 750; }
.discipline-overview-count { color: #b6d9f2; font-size: 12px; font-variant-numeric: tabular-nums; }
.discipline-overview-head a, .discipline-overview-note button { color: #c1e7ff; font-size: 12px; text-decoration: underline; text-underline-offset: 3px; }
.discipline-overview-head a { margin-left: auto; padding: 5px 0; white-space: nowrap; }
.discipline-overview-list { margin: 3px 0 0; padding: 0; list-style: none; }
.discipline-overview-list li + li { border-top: 1px solid #829fca35; }
.discipline-overview-list label { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; align-items: center; gap: 9px; min-height: 42px; padding: 5px 0; font-size: 13px; }
.discipline-overview-list input { width: 16px; height: 16px; margin: 0; accent-color: #9ddcea; }
.discipline-overview-list input:enabled { cursor: pointer; }
.discipline-overview-task { overflow-wrap: anywhere; }
.is-completed .discipline-overview-task { color: #b2c8e4; text-decoration: line-through; text-decoration-thickness: 1px; }
.discipline-overview-list small, .discipline-overview-note { color: #b2c8e4; font-size: 12px; }
.discipline-overview-note { margin: 6px 0 0; }
.records-discipline :is(a, button, input):focus-visible { outline: 2px solid #9ddcea; outline-offset: 3px; }
</style>
