<script setup>
import { computed, onMounted, ref } from 'vue'
import { listChatMemories, getChatMemory } from '@/api/chatMemories'
import { memoryActionPayload } from '@/utils/chatMemoryActions'
import { useActionsStore } from '@/stores/actions'
import { createPrepareKey } from '@/api/actions'
import ActionCard from './ActionCard.vue'

const emit = defineEmits(['close'])
const actions = useActionsStore()
const memories = ref([])
const selected = ref(null)
const detail = ref(null)
const draft = ref({ content: '', kind: 'fact', eventDate: '', expiresAt: '' })
const cards = ref([])
const loading = ref(false)
const error = ref('')
let selectedRequest = 0
const detailId = computed(() => selected.value?.id ?? selected.value?.memory_id)
const sourceMessageIds = computed(() => detail.value?.source_message_ids || detail.value?.sourceMessageIds || [])

function unwrap(response) { return response?.data?.data ?? response?.data ?? response }
async function load() {
  loading.value = true; error.value = ''
  try {
    const data = unwrap(await listChatMemories())
    memories.value = Array.isArray(data) ? data : (data?.items || data?.records || [])
  } catch (e) { error.value = e?.message || '记忆列表暂时无法加载' }
  finally { loading.value = false }
}
async function select(memory) {
  selected.value = memory; detail.value = null; cards.value = []; error.value = ''
  const request = ++selectedRequest
  try {
    const loaded = unwrap(await getChatMemory(memory.id ?? memory.memory_id))
    if (request !== selectedRequest) return
    detail.value = loaded
    draft.value = {
      content: detail.value?.content || '',
      kind: detail.value?.kind || 'fact',
      eventDate: String(detail.value?.event_date || detail.value?.eventDate || '').slice(0, 10),
      expiresAt: String(detail.value?.expires_at || detail.value?.expiresAt || '').slice(0, 10),
    }
  }
  catch (e) { if (request === selectedRequest) error.value = e?.message || '记忆详情暂时无法加载' }
}
async function refreshAfterAction() {
  const target = detailId.value
  await load()
  if (!target || target !== detailId.value) return
  const updated = memories.value.find(memory => (memory.id ?? memory.memory_id) === target)
  if (updated) await select(updated)
  else {
    selectedRequest++
    selected.value = null
    detail.value = null
    cards.value = []
  }
}
async function prepare(kind) {
  if (!detail.value) return
  error.value = ''
  try {
    const memoryId = detail.value.id ?? detail.value.memory_id
    const version = detail.value.version ?? detail.value.memory_version
    const payload = kind === 'memory.edit'
      ? { memoryId, expectedVersion: version, content: draft.value.content.trim(), kind: draft.value.kind, eventDate: draft.value.eventDate || null, expiresAt: draft.value.expiresAt || null }
      : { memoryId, expectedVersion: version }
    const sourceSessionId = detail.value.source_session_id || detail.value.sourceSessionId
    const sourceMessageId = detail.value.source_message_id || detail.value.sourceMessageId || sourceMessageIds.value[0]
    if (sourceSessionId) payload.sourceSessionId = sourceSessionId
    if (sourceMessageId) payload.sourceMessageId = sourceMessageId
    const card = await actions.prepare(kind, memoryActionPayload(kind, payload), createPrepareKey())
    cards.value = [...cards.value.filter(item => item.id !== card.id), card]
  } catch (e) { error.value = e?.message || '暂时无法准备记忆操作卡' }
}
onMounted(load)
</script>

<template>
  <Teleport to="body">
    <div class="memory-backdrop" @click.self="emit('close')" @keydown.esc.stop="emit('close')">
      <section class="memory-panel" role="dialog" aria-modal="true" aria-label="聊天记忆管理">
        <header class="memory-header">
          <div class="memory-head-copy">
            <span class="memory-kicker" aria-hidden="true">CHAT MEMORY // ARCHIVE</span>
            <div class="memory-title-row">
              <strong>聊天记忆</strong>
              <span class="memory-count">{{ memories.length }} 条已生效</span>
            </div>
            <p>修改或遗忘都先准备操作卡，确认后才会生效。</p>
          </div>
          <button type="button" class="memory-close" data-sfx="close" @click="emit('close')">关闭</button>
        </header>
        <p v-if="error" role="alert" class="memory-error">{{ error }}</p>
        <div v-if="loading || memories.length" class="memory-columns">
          <nav aria-label="记忆列表">
            <p v-if="loading" class="memory-loading">正在读取记忆…</p>
            <button
              v-for="memory in memories"
              :key="memory.id || memory.memory_id"
              type="button"
              :class="{ active: (memory.id ?? memory.memory_id) === detailId }"
              @click="select(memory)"
            >
              <span class="memory-item-text">{{ memory.content || '（无内容）' }}</span>
              <small>{{ { fact: '事实', preference: '偏好', plan: '计划', event: '事件' }[memory.kind] || memory.kind || '记忆' }} · {{ memory.source_date || '日期未知' }}</small>
            </button>
          </nav>
          <article v-if="detail" class="memory-editor">
            <div class="memory-source-strip">
              <span class="memory-badge">{{ { fact: '事实', preference: '偏好', plan: '计划', event: '事件' }[detail.kind] || detail.kind || '记忆' }}</span>
              <span>来源日期 · {{ detail.source_date || detail.sourceDate || '日期未知' }}</span>
            </div>
            <p v-if="sourceMessageIds.length" class="memory-source-ids">来源消息：{{ sourceMessageIds.join('、') }}</p>
            <label>记忆内容<textarea v-model="draft.content" maxlength="2000" /></label>
            <div class="memory-meta-grid">
              <label>类型<select v-model="draft.kind"><option value="fact">事实</option><option value="preference">偏好</option><option value="plan">计划</option><option value="event">事件</option></select></label>
              <label>事实日期（可留空）<input v-model="draft.eventDate" type="date"></label>
              <label>有效至（可留空）<input v-model="draft.expiresAt" type="date"></label>
            </div>
            <div class="memory-actions">
              <button type="button" class="memory-btn-edit" :disabled="!draft.content.trim()" @click="prepare('memory.edit')">准备修改卡</button>
              <button type="button" class="forget" @click="prepare('memory.forget')">准备遗忘卡</button>
            </div>
            <ActionCard v-for="card in cards" :key="card.id" :proposal="card" :hide-edit="true" @updated="refreshAfterAction" />
          </article>
          <div v-else class="memory-placeholder-card">
            <span class="memory-placeholder-tag" aria-hidden="true">INSPECTOR STANDBY</span>
            <p class="memory-placeholder">从左侧选择一条记忆，查看来源日期并准备修改或遗忘操作卡。</p>
          </div>
        </div>
        <div v-else class="memory-empty-deck">
          <div class="memory-empty-lead">
            <span class="memory-empty-mark" aria-hidden="true">00</span>
            <div>
              <h3>还没有已生效的聊天记忆。</h3>
              <p>选择一条记忆查看来源和可用操作；在对话中确认记住的信息会自动归档到这里。</p>
            </div>
          </div>
          <div class="memory-guide-grid" aria-hidden="true">
            <div class="memory-guide-card"><span>01 / FACT</span><b>个人事实与背景</b><small>长期居住城市、作息习惯或重要经历</small></div>
            <div class="memory-guide-card"><span>02 / PREFERENCE</span><b>偏好与忌口</b><small>喜欢的沟通语气、饮食偏好与作息节奏</small></div>
            <div class="memory-guide-card"><span>03 / PLAN</span><b>进行中的计划</b><small>学习目标、日程节点与有效期记忆</small></div>
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.memory-backdrop { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; padding: clamp(14px, 3vw, 28px); background: #030c29cc; backdrop-filter: blur(5px); }
.memory-panel { width: min(920px, 100%); max-height: min(84dvh, 720px); overflow: auto; background: #f5f9ff; color: #0f2448; border: 2px solid #50edfa99; border-radius: 20px 6px 20px 8px; box-shadow: 0 28px 72px -14px #010824eb, 10px 12px 0 #020b24d9, -4px 4px 0 #ee246a88; animation: memory-in .22s cubic-bezier(.16, 1, .3, 1) both; }
.memory-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding: 18px 22px 16px; background: linear-gradient(125deg, #061848 0%, #0d317c 75%, #1143a3 100%); border-bottom: 3px solid var(--cyan, #50edfa); color: #f4f9ff; }
.memory-kicker { display: inline-block; padding: 2px 8px; margin-bottom: 6px; background: #e1ff57; color: #071940; font: italic 900 11px var(--font-display); letter-spacing: .1em; transform: skew(-8deg); }
.memory-title-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.memory-title-row strong { font-size: 21px; font-weight: 900; letter-spacing: -.03em; }
.memory-count { padding: 2px 9px; background: #50edfa24; border: 1px solid #50edfa88; color: #8af7ff; font: 700 11px var(--font-display); letter-spacing: .06em; }
.memory-header p { margin: 5px 0 0; color: #bdd8f8; font-size: 12px; }
.memory-close { flex: none; min-height: 40px; padding: 7px 18px; border-radius: 10px 3px 10px 3px; background: #f8fbff; color: #091d46; font-weight: 900; font-size: 13px; transform: rotate(2deg); box-shadow: 0 8px 18px -6px #01092480, 4px 4px 0 #ee246a; transition: transform .18s, background .18s; }
.memory-close:hover { background: #50edfa; transform: rotate(0) translateY(-2px); }
.memory-close:focus-visible { outline: 2px solid #50edfa; outline-offset: 3px; }
.memory-error { margin: 14px 22px 0; padding: 10px 14px; background: #ffe2ed; border-left: 4px solid #c32156; color: #8e163f; font-size: 13px; font-weight: 600; }
.memory-columns { display: grid; grid-template-columns: minmax(220px, .82fr) 1.18fr; gap: 20px; padding: 20px 22px 22px; }
.memory-columns nav { display: flex; flex-direction: column; gap: 8px; max-height: 54dvh; overflow: auto; padding-right: 4px; }
.memory-loading { margin: 0; padding: 14px 0; color: #405779; font-size: 13px; }
.memory-columns nav button { text-align: left; padding: 11px 13px; border: 1px solid #bfd1eb; border-left: 4px solid #1762ff; background: #fff; color: #11244b; transition: background .15s, transform .15s; }
.memory-columns nav button:hover { background: #e7f3ff; transform: translateX(3px); }
.memory-columns nav button.active { background: #09245e; color: #f6fbff; border-color: #50edfa; border-left-color: #50edfa; box-shadow: 4px 4px 0 #ee246a; }
.memory-item-text { display: block; font-size: 13.5px; font-weight: 700; line-height: 1.5; }
.memory-columns nav button small { display: block; color: #566c8d; margin-top: 4px; font-size: 11px; }
.memory-columns nav button.active small { color: #8ff1fb; }
.memory-editor { display: grid; gap: 11px; align-content: start; padding-left: 20px; border-left: 2px dashed #bdd0ea; }
.memory-source-strip { display: flex; align-items: center; gap: 10px; font-size: 12px; color: #365077; font-weight: 700; }
.memory-badge { padding: 2px 8px; background: #09245e; color: #50edfa; font-size: 11px; font-weight: 800; transform: skew(-8deg); }
.memory-source-ids { margin: 0; font-size: 11.5px; color: #536b8e; }
.memory-editor label { display: grid; gap: 5px; font-size: 12px; font-weight: 800; color: #193564; }
.memory-editor textarea, .memory-editor select, .memory-editor input { width: 100%; border: 1.5px solid #96b3de; background: #fff; color: #0f2448; padding: 9px 11px; font: inherit; font-size: 13.5px; }
.memory-editor textarea { min-height: 104px; resize: vertical; line-height: 1.65; }
.memory-editor :is(textarea, select, input):focus { outline: none; border-color: #124bd8; box-shadow: 3px 3px 0 #50edfa80; }
.memory-meta-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.memory-actions { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 4px; }
.memory-btn-edit, .memory-actions .forget { min-height: 40px; padding: 8px 16px; font-weight: 800; font-size: 13px; transform: skew(-5deg); transition: transform .15s; }
.memory-btn-edit { background: #124bd8; color: #fff; box-shadow: 3px 3px 0 #50edfa; }
.memory-btn-edit:disabled { opacity: .5; box-shadow: none; }
.memory-actions .forget { background: #ffe4ee; color: #a71849; border: 1px solid #ee246a66; }
.memory-placeholder-card { display: grid; align-content: center; gap: 8px; padding: 26px; background: #eaf2ff; border: 1px dashed #82a4d8; color: #2b456d; }
.memory-placeholder-tag { font: italic 800 12px var(--font-display); letter-spacing: .1em; color: #124bd8; }
.memory-placeholder { margin: 0; color: #405779; font-size: 13px; line-height: 1.7; }
.memory-empty-deck { padding: 22px; display: grid; gap: 18px; background: linear-gradient(180deg, #f5f9ff 0%, #eaf2ff 100%); }
.memory-empty-lead { display: flex; align-items: center; gap: 16px; padding: 16px 18px; background: #092259; color: #f4f9ff; border-left: 5px solid #50edfa; box-shadow: 5px 5px 0 #ee246a99; }
.memory-empty-mark { flex: none; font: italic 900 42px/.9 var(--font-display); color: #e1ff57; transform: rotate(-6deg); }
.memory-empty-lead h3 { margin: 0; font-size: 17px; font-weight: 900; }
.memory-empty-lead p { margin: 5px 0 0; font-size: 12.5px; color: #bed9fa; line-height: 1.6; }
.memory-guide-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.memory-guide-card { padding: 13px 14px; background: #fff; border: 1px solid #c3d5ef; border-top: 3px solid #1762ff; display: grid; gap: 4px; }
.memory-guide-card span { font: italic 800 11px var(--font-display); letter-spacing: .08em; color: #124bd8; }
.memory-guide-card b { font-size: 13.5px; color: #11244b; }
.memory-guide-card small { font-size: 11.5px; color: #4e6485; line-height: 1.5; }
@keyframes memory-in { from { opacity: 0; transform: translateY(10px) scale(.985); } to { opacity: 1; transform: none; } }
@media (max-width: 720px) {
  .memory-columns, .memory-meta-grid, .memory-guide-grid { grid-template-columns: 1fr; }
  .memory-editor { border-left: 0; border-top: 2px dashed #bdd0ea; padding: 16px 0 0; }
}
@media (prefers-reduced-motion: reduce) { .memory-panel { animation: none; } }
</style>
