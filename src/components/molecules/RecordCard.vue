<script setup>
import { computed, watch } from 'vue'
import { timeAgo } from '@/utils/time'
import { typeMap, moodMap } from '@/constants/tags'
import { MOOD_COLOR } from '@/constants/moodColor'
import { vCardLift } from '@/composables/useCardLift'
import { recordIndexingState, shouldPollRecord } from '@/utils/recordIndexing'
import { useRecordPolling } from '@/composables/useRecordPolling'
import { useRecordsStore } from '@/stores/records'
import { diaryPreview, diaryPreviewMarkdown } from '@/utils/diaryText'
import DiaryMarkdown from './DiaryMarkdown.vue'

const props = defineProps({
  record: { type: Object, required: true },
  active: { type: Boolean, default: false },
  featured: { type: Boolean, default: false },
  arrival: { type: Boolean, default: false },
  layoutVariant: { type: Number, default: 0 },
  editorial: { type: Boolean, default: false },
  mobileRow: Boolean,
  rowTime: { type: String, default: '' },
})

const emit = defineEmits(['open', 'retry', 'delete'])

const status = computed(() => props.record.status)
const indexing = computed(() => recordIndexingState(props.record))
const records = useRecordsStore()
const { startPolling, stopPolling, pollingRecordId } = useRecordPolling({ loadRecord: (id, isCurrent) => records.fetchRecord(id, { isCurrent }) })
watch(() => [props.record.id, shouldPollRecord(props.record)], ([id, pending]) => {
  if (indexing.value && pending && pollingRecordId.value !== id) startPolling(id)
  else if (!pending) stopPolling()
}, { immediate: true })
const memoryDisabled = computed(() => String(props.record.memory_state ?? props.record.memoryState ?? '').toUpperCase() === 'DISABLED')
const memoryReady = computed(() => String(props.record.memory_state ?? props.record.memoryState ?? '').toUpperCase() === 'READY')
const timeText = computed(() => timeAgo(props.record.created_at))

const chunks = computed(() => props.record.chunks || [])
const firstChunk = computed(() => chunks.value[0])
const isMulti = computed(() => chunks.value.length > 1)

const preview = computed(() => diaryPreview(props.record))
const previewMarkdown = computed(() => diaryPreviewMarkdown(props.record))
const mobileCopy = computed(() => {
  const text = preview.value
  const title = props.record.title?.trim() || firstChunk.value?.metadata?.title?.trim()
  if (title) return { title, summary: text === title ? '' : text }
  const breakAt = text.search(/[\n。！？；，]/u)
  if (breakAt > 0 && breakAt <= 28) {
    return { title: text.slice(0, breakAt), summary: text.slice(breakAt + 1).trim() }
  }
  return { title: text || '（空记录）', summary: '' }
})
const mobileStatus = computed(() => ({
  record_only: '仅记录', processing: 'AI 整理中', reviewing: '待审核', failed: '处理失败',
})[status.value] || '')

const types = computed(() =>
  [...new Set(chunks.value.map(c => c.metadata?.contentType).filter(Boolean))]
)

const moodChips = computed(() => (firstChunk.value?.metadata?.mood || []).slice(0, 2))
const userTags = computed(() => {
  const values = new Set()
  for (const chunk of chunks.value) {
    const tags = chunk.metadata?.userTags ?? chunk.metadata?.user_tags ?? chunk.metadata?.tags ?? []
    if (Array.isArray(tags)) tags.forEach(tag => { if (tag) values.add(String(tag)) })
  }
  return [...values]
})

</script>

<template>
  <div v-if="mobileRow" class="mobile-record-item" :data-list-key="`record-${record.id}`">
    <button type="button" :class="['mobile-record-row', status, { featured, active, arrival }]"
      data-object-source="record" :data-object-id="record.id" :aria-current="active || undefined" @click="emit('open', $event)">
      <span class="mobile-row-time">{{ rowTime }}</span>
      <span class="mobile-row-copy">
        <span class="mobile-row-heading"><strong>{{ mobileCopy.title }}</strong><small v-if="mobileStatus">{{ mobileStatus }}</small></span>
        <span v-if="status === 'failed' && record.fail_reason" class="mobile-row-summary">{{ record.fail_reason }}</span>
        <span v-else-if="mobileCopy.summary" class="mobile-row-summary">{{ mobileCopy.summary }}</span>
        <span v-if="indexing" class="mobile-row-index" :data-indexing="indexing.key">{{ indexing.readabilityLabel }} · {{ indexing.label }}</span>
        <span v-else-if="memoryDisabled" class="mobile-row-index">已永久移出记忆</span>
      </span>
      <span class="mobile-row-arrow" aria-hidden="true" />
    </button>
    <div v-if="status === 'failed'" class="mobile-row-actions">
      <button type="button" @click="emit('retry', record)">重试</button>
      <button type="button" @click="emit('delete', record)">删除</button>
    </div>
  </div>
  <div v-else :class="['record-layout', `layout-${layoutVariant}`, { featured, editorial }]" :data-list-key="`record-${record.id}`">
  <span v-if="editorial" class="record-paper-label" aria-hidden="true">{{ status === 'record_only' ? 'JUST A MOMENT' : status === 'reviewing' ? 'TO BE CONTINUED' : status === 'processing' ? 'IN THE MAKING' : status === 'failed' ? 'TRY AGAIN' : 'LIFE IN PROGRESS' }}</span>
  <!-- processing：转圈 + "AI 整理中" -->
  <div v-card-lift v-if="status === 'processing'" :class="['record-card', 'card', 'processing', `layout-${layoutVariant}`, { active, featured, arrival }]" :data-object-source="'record'" :data-object-id="record.id" role="button" tabindex="0" aria-label="查看处理中的记录" @keydown.enter.self="emit('open', $event)" @keydown.space.self.prevent="emit('open', $event)" @click="emit('open', $event)">
    <div class="record-meta">
      <span class="record-time">{{ timeText }}</span>
      <span class="tag tag-processing"><span class="spinner" />AI 整理中</span>
    </div>
    <DiaryMarkdown class="record-summary record-raw-preview" :source="previewMarkdown" compact />
  </div>

  <!-- failed：红字原因 + 重试 + 删除 -->
  <div v-card-lift v-else-if="status === 'failed'" :class="['record-card', 'card', 'failed', `layout-${layoutVariant}`, { active, featured, arrival }]" :data-object-source="'record'" :data-object-id="record.id" role="button" tabindex="0" @keydown.enter.self="emit('open', $event)" @keydown.space.self.prevent="emit('open', $event)" @click="emit('open', $event)">
    <div class="record-meta">
      <span class="record-time">{{ timeText }}</span>
      <span class="tag" style="color:var(--danger);background:var(--danger-bg)">失败</span>
    </div>
    <DiaryMarkdown class="record-summary record-raw-preview" :source="previewMarkdown" compact />
    <div class="status-failed-row">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></svg>
      {{ record.fail_reason || '处理失败' }}
    </div>
    <div class="failed-ops">
      <button class="chip chip-accent" @click.stop="emit('retry', record)">重试</button>
      <button class="chip chip-danger" @click.stop="emit('delete', record)">删除</button>
    </div>
  </div>

  <div v-card-lift v-else-if="status === 'record_only'"
    :class="['record-card', 'card', status, `layout-${layoutVariant}`, { active, featured, arrival }]"
    data-object-source="record"
    :data-object-id="record.id"
    role="button" tabindex="0" :aria-label="preview || '查看仅保存记录'"
    @keydown.enter.self="emit('open', $event)" @keydown.space.self.prevent="emit('open', $event)"
    @click="emit('open', $event)"
  >
    <div class="record-meta">
      <span class="record-time">{{ timeText }}</span>
      <span class="tag tag-record-only">仅记录 · 尚未交给 AI</span>
    </div>
    <DiaryMarkdown class="record-summary record-raw-preview" :source="preview ? previewMarkdown : '（空记录）'" compact />
  </div>

  <!-- reviewing / done -->
  <div v-card-lift
    v-else
    :class="['record-card', 'card', status, `layout-${layoutVariant}`, { active, featured, arrival }]"
    data-object-source="record"
    :data-object-id="record.id"
    role="button" tabindex="0" :aria-label="preview || '查看日记'"
    @keydown.enter.self="emit('open', $event)" @keydown.space.self.prevent="emit('open', $event)"
    @click="emit('open', $event)"
  >
    <div class="record-meta">
      <span class="record-time">{{ timeText }}</span>
      <div class="record-tags">
        <span v-for="t in types" :key="t" class="tag tag-type">{{ typeMap[t] || t }}</span>
        <span v-if="status === 'reviewing'" class="tag tag-processing">待审核</span>
        <template v-if="indexing"><span class="tag" :class="indexing.readable ? 'tag-memory-ready' : 'tag-memory-removed'">{{ indexing.readabilityLabel }}</span><span class="tag tag-indexing" :data-indexing="indexing.key"><span v-if="indexing.moving" class="spinner" />{{ indexing.label }}</span></template>
        <template v-else><span v-if="memoryReady" class="tag tag-memory-ready">已就绪</span><span v-if="memoryDisabled" class="tag tag-memory-removed">已永久移出记忆</span></template>
        <span v-for="m in moodChips" :key="m" class="tag">
          <span class="dot" :style="{ background: MOOD_COLOR[m] || '#999' }" />{{ moodMap[m] || m }}
        </span>
      </div>
    </div>
    <DiaryMarkdown class="record-title diary-preview" :source="preview ? previewMarkdown : '（空记录）'" compact />
    <p v-if="indexing" class="record-indexing-hint" role="status">{{ indexing.hint }}</p>
    <div v-if="(firstChunk?.metadata?.keywords || []).length" class="record-keywords">
      <span v-for="k in firstChunk.metadata.keywords" :key="k" class="keyword">{{ k }}</span>
    </div>
    <div v-if="userTags.length" class="record-user-tags" aria-label="自由标签">
      <span v-for="tag in userTags" :key="tag">{{ tag }}</span>
    </div>
    <div v-if="isMulti" class="record-footer">
      <span class="chunk-count">
        <svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
        {{ chunks.length }} 个片段
      </span>
    </div>
  </div>
  </div>
</template>

<style scoped>
.record-card {
  padding: 14px 16px; margin-bottom: 10px; cursor: pointer; transition: box-shadow .18s ease, border-color .18s ease;
  position: relative; overflow: hidden;
}
.record-user-tags{display:flex;flex-wrap:wrap;gap:5px;margin-top:7px}.record-user-tags span{padding:2px 7px;border:1px solid #65d9ff65;border-radius:3px;color:var(--cyan,#65d9ff);font-size:10px;line-height:1.4}
/* 左缘墨蓝条 */
.record-card::before {
  content: ""; position: absolute; left: 0; top: 12px; bottom: 12px;
  width: 3px; border-radius: 2px; background: var(--accent);
  opacity: 0; transition: opacity .18s;
}
.record-card.active::before,
.record-card.reviewing::before { opacity: 1; }
.record-card.processing::before, .record-card.failed::before { background: none; }
.record-card.processing { border-color: var(--processing); }
.record-card.failed { border-color: var(--danger); }
.record-card.record_only::before { opacity: 1; background: var(--cyan); }
.tag-record-only { color: var(--cyan); background: #00d9ff16; }
.tag-memory-ready { color:#dfff4f; background:#dfff4f12; border:1px solid #dfff4f55; }
.tag-memory-removed { color: #ffb3c0; background: #ff4b6e1f; border: 1px solid #ff8fa366; }
.tag-indexing{color:var(--text-mid);gap:5px}.tag-indexing[data-indexing="failed"]{color:#ffb3c0}.tag-indexing .spinner{height:10px;width:10px}.record-indexing-hint{margin:7px 0 0;font-size:11px;line-height:1.7;color:var(--text-mid)}
.record-raw-preview { white-space: pre-line; }
.diary-preview { white-space: pre-line; overflow-wrap: anywhere; }

.record-meta {
  display: flex; justify-content: space-between; align-items: center; margin-bottom: 5px;
}
.record-time { font-family: var(--font-mono); font-size: 11px; color: var(--text-low); }
.record-tags { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
.record-title { font-size: 15.5px; font-weight: 600; line-height: 1.45; }
.record-summary {
  font-size: 13px; color: var(--text-mid); margin-top: 2px;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.record-keywords { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
.record-footer { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; }
.chunk-count {
  font-family: var(--font-mono); font-size: 11px; color: var(--accent);
  display: inline-flex; align-items: center; gap: 5px;
}
.chunk-count svg { width: 12px; height: 12px; stroke: var(--accent); fill: none; stroke-width: 2; }

.failed-ops { display: flex; gap: 8px; margin-top: 10px; }
.failed-ops .chip { cursor: pointer; }
.chip-accent { color: var(--accent); }
.chip-danger { color: var(--danger); }

.record-card { padding:20px 22px; border-radius:2px; border:1px solid #d9e6ff; box-shadow:4px 5px 0 #020c3425; animation:none; }
.record-card.arrival { animation:record-arrival 1.4s ease both; }
@keyframes record-arrival { 0%,100%{box-shadow:4px 5px 0 #020c3425} 25%,65%{box-shadow:0 0 0 3px var(--cyan),0 0 24px #50edfa60} }
.record-card::before { top:0; bottom:0; width:4px; border-radius:0; }
.record-card:hover, .record-card:focus-visible { border-color:var(--cyan); box-shadow:5px 6px 0 #020c3445; }
.record-title { font-family:var(--font); font-size:16px; font-weight:800; line-height:1.6; }
.record-summary { line-height:1.9; font-size:12px; }
.record-time { font-family:var(--font); font-size:10px; }
.record-card :deep(.tag) { border-radius:2px; font-size:10px; padding:2px 6px; }
@media(max-width:599px){.record-card{padding:17px 18px}.record-meta{flex-wrap:wrap;gap:7px}.record-title{font-size:15px}}
/* Picking a record feels like lifting it off the stack. */
.record-layout { min-width:0; width:100%; }
.record-card { width:100%; transform-origin:50% 75%; transition:box-shadow .28s ease,border-color .28s ease; }
.record-card.active { border-color:var(--cyan); box-shadow:0 0 0 1px #50edfa50,8px 14px 0 #020c3440; }
@media(hover:hover) {
 .record-card:hover { z-index:2; box-shadow:0 13px 28px #01092340,0 0 0 1px #50edfa70; }
}
@media(prefers-reduced-motion:reduce) { .record-card { transition:none; } .record-card.arrival { animation:none; border-color:var(--cyan); } }
</style>
