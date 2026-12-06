<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { setDisciplineCompletion } from '@/api/discipline'
import { refreshDiscipline, useDisciplineDay } from '@/composables/useDisciplineDay'

const props = defineProps({ date: { type: String, required: true } })

const { day, loading, error, canRead, editable, reload } = useDisciplineDay(props.date)
const busyId = ref('')
const toggleError = ref('')

function refreshFromElsewhere() {
  if (document.visibilityState !== 'hidden') reload()
}
onMounted(() => {
  window.addEventListener('focus', refreshFromElsewhere)
  document.addEventListener('visibilitychange', refreshFromElsewhere)
})
onUnmounted(() => {
  window.removeEventListener('focus', refreshFromElsewhere)
  document.removeEventListener('visibilitychange', refreshFromElsewhere)
})

async function toggle(item) {
  if (busyId.value || !editable.value) return
  busyId.value = item.id
  toggleError.value = ''
  try {
    await setDisciplineCompletion(props.date, item.id, {
      completed: !item.completed,
      expectedVersion: item.version,
    })
    refreshDiscipline()
  } catch (failure) {
    toggleError.value = failure.message || '更新失败，请重试'
    reload()
  } finally {
    busyId.value = ''
  }
}
</script>

<template>
  <section class="chat-discipline-card" aria-label="今日自律清单">
    <header>
      <strong>今日自律</strong>
      <span v-if="day">{{ day.completed }}/{{ day.total }} 已完成</span>
    </header>
    <div v-if="loading && !day" class="chat-discipline-state" role="status">正在读取清单…</div>
    <div v-else-if="error" class="chat-discipline-state" role="alert">{{ error }}<button type="button" @click="reload">重试</button></div>
    <div v-else-if="!day || !day.items?.length" class="chat-discipline-state">今天还没有自律任务。</div>
    <ul v-else>
      <li v-for="item in day.items" :key="item.id">
        <button
          type="button"
          class="chat-discipline-row"
          role="checkbox"
          :aria-checked="item.completed"
          :disabled="busyId === item.id || !editable"
          @click="toggle(item)"
        >
          <span class="chat-discipline-box" aria-hidden="true">{{ item.completed ? '✓' : '' }}</span>
          <span class="chat-discipline-title">{{ item.title }}</span>
          <small>{{ item.repeat === 'DAILY' ? '每天' : '仅今天' }}</small>
        </button>
      </li>
    </ul>
    <p v-if="toggleError" class="chat-discipline-error" role="alert">{{ toggleError }}</p>
    <p v-else-if="!editable && canRead" class="chat-discipline-state">只有今天的清单可以直接勾选。</p>
  </section>
</template>

<style scoped>
.chat-discipline-card { margin-top:10px; padding:12px 14px; background:#f4f8ff; color:#12305c; border-radius:14px 4px 16px 5px; }
.chat-discipline-card header { display:flex; align-items:baseline; justify-content:space-between; gap:10px; margin-bottom:8px; }
.chat-discipline-card header strong { font:800 14px var(--font); }
.chat-discipline-card header span { color:#3b5f8a; font-size:11px; }
.chat-discipline-card ul { display:flex; flex-direction:column; gap:4px; margin:0; padding:0; list-style:none; }
.chat-discipline-row { display:flex; align-items:center; gap:9px; width:100%; padding:7px 8px; border:0; background:none; color:inherit; text-align:left; cursor:pointer; border-radius:8px; }
.chat-discipline-row:hover:not(:disabled) { background:#e3eeff; }
.chat-discipline-row:disabled { opacity:.55; cursor:default; }
.chat-discipline-box { display:inline-flex; align-items:center; justify-content:center; width:20px; height:20px; flex:0 0 20px; border:1.5px solid #3b5f8a; border-radius:4px 2px 4px 2px; font-size:13px; font-weight:900; }
.chat-discipline-row[aria-checked="true"] .chat-discipline-box { background:#134bec; border-color:#134bec; color:#fff; }
.chat-discipline-title { flex:1; min-width:0; font-size:13px; overflow-wrap:anywhere; }
.chat-discipline-row small { color:#58759c; font-size:10px; }
.chat-discipline-state { color:#3b5f8a; font-size:12px; }
.chat-discipline-state button { margin-left:8px; border:0; background:none; color:#134bec; font-weight:700; cursor:pointer; }
.chat-discipline-error { margin:8px 0 0; color:#b0184d; font-size:12px; }
</style>
