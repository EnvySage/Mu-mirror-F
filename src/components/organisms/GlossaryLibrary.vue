<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { cancelAction, confirmAction, createPrepareKey } from '@/api/actions'
import { getGlossaryRevisions } from '@/api/glossary'
import GlossaryRevisionDetail from '@/components/molecules/GlossaryRevisionDetail.vue'
import TermCard from '@/components/molecules/TermCard.vue'
import DetailSheet from '@/components/organisms/DetailSheet.vue'
import { useAuthStore } from '@/stores/auth'
import { useGlossaryStore } from '@/stores/glossary'
import { useToastStore } from '@/stores/toast'
import { useUIStore } from '@/stores/ui'

const auth = useAuthStore()
const glossary = useGlossaryStore()
const toast = useToastStore()
const ui = useUIStore()
const labels = { revision: '词义修订', pending: '待确认', confirmed: '已生效', dismissed: '已忽略' }
const revisions = ref([])
const revisionError = ref('')
const revisionsLoading = ref(false)
const filter = ref('all')
const board = ref(null)
const selectedKey = ref(null)
const addOpen = ref(false)
const actionBusy = ref(false)
const detailError = ref('')
const addDraft = ref({ term: '', aliasesText: '', description: '' })
let revisionLoad = 0

const groups = computed(() => ({
  revision: revisions.value.map(card => ({
    key: 'revision-' + card.id, group: 'revision', title: card.preview.term,
    description: card.payload.description, card,
  })),
  ...Object.fromEntries(['pending', 'confirmed', 'dismissed'].map(group => [
    group, glossary[group].map(term => ({
      key: 'term-' + term.id, group, title: term.term, description: term.description, term,
    })),
  ])),
}))
const entries = computed(() => Object.values(groups.value).flat())
const visibleEntries = computed(() => filter.value === 'all' ? entries.value : groups.value[filter.value])
const selected = computed(() => entries.value.find(entry => entry.key === selectedKey.value))
const filters = computed(() => [
  { id: 'all', label: '全部', count: entries.value.length },
  ...Object.entries(labels).map(([id, label]) => ({ id, label, count: groups.value[id].length })),
])

function chooseFilter(id) {
  filter.value = id
  if (board.value) board.value.scrollTop = 0
}

function openDetail(entry) {
  detailError.value = ''
  selectedKey.value = entry.key
}

function closeDetail() {
  selectedKey.value = null
  addOpen.value = false
}

async function loadRevisions() {
  const request = ++revisionLoad
  revisionsLoading.value = true
  revisionError.value = ''
  try {
    const response = await getGlossaryRevisions()
    if (request === revisionLoad) revisions.value = response.data || []
  } catch (cause) {
    if (request === revisionLoad && cause.code !== 404) revisionError.value = '词义修订加载失败'
  } finally {
    if (request === revisionLoad) revisionsLoading.value = false
  }
}

watch(() => auth.user?.id, () => {
  closeDetail()
  revisions.value = []
  glossary.fetch()
  loadRevisions()
}, { immediate: true })

async function extract() {
  if (await glossary.extract()) {
    await loadRevisions()
    toast.success('查找完成，可以查看新词和词义修订建议')
  } else toast.error(glossary.error || '从日记找词失败')
}

async function decideRevision(accept) {
  const entry = selected.value
  if (actionBusy.value || !entry?.card) return
  const { card } = entry
  const owner = auth.user?.id
  actionBusy.value = true
  detailError.value = ''
  try {
    const response = accept
      ? await confirmAction(card.id, { expectedVersion: card.version, requestId: createPrepareKey() })
      : await cancelAction(card.id, { expectedVersion: card.version })
    if (auth.user?.id !== owner) return
    if (response.data?.state !== (accept ? 'SUCCEEDED' : 'CANCELLED')) {
      throw new Error('这项词义修订的状态已变化')
    }
    if (selectedKey.value === entry.key) closeDetail()
    revisions.value = revisions.value.filter(item => item.id !== card.id)
    await Promise.all([glossary.fetch(), loadRevisions()])
    toast.success(accept ? '新释义已生效' : '已忽略这项修订')
  } catch (cause) {
    if (selectedKey.value === entry.key) detailError.value = cause.message || '无法处理这项词义修订'
  } finally {
    actionBusy.value = false
  }
}

async function updateTerm(term, action, data) {
  if (actionBusy.value) return
  actionBusy.value = true
  const result = action === 'update' ? await glossary.update(term.id, data) : await glossary[action](term.id)
  actionBusy.value = false
  if (!result) {
    toast.error(glossary.error || '操作失败')
    return
  }
  if (action !== 'update' && selectedKey.value === 'term-' + term.id) closeDetail()
  const feedback = { confirm: '词条已生效', update: '释义已保存', dismiss: '词条已移到已忽略', remove: '词条已删除' }
  toast.success(feedback[action])
}

async function openSource(recordId, termId) {
  closeDetail()
  await nextTick()
  ui.openRecordWithActivity(recordId, termId == null ? [] : {
    kind: 'glossary.source_opened', subjectId: termId, otherId: recordId,
  })
}

async function submitAdd() {
  if (actionBusy.value) return
  const { term, aliasesText, description } = addDraft.value
  if (!term.trim() || !description.trim()) {
    toast.warning('词条和释义都要填')
    return
  }
  const aliases = aliasesText.split(/[、,，\s]+/).filter(Boolean)
  actionBusy.value = true
  const ok = await glossary.add({ term: term.trim(), aliases, description: description.trim() })
  actionBusy.value = false
  if (!ok) {
    toast.error(glossary.error || '新增失败')
    return
  }
  closeDetail()
  addDraft.value = { term: '', aliasesText: '', description: '' }
  chooseFilter('confirmed')
  toast.success('词条已加入词典')
}
</script>

<template>
  <div class="glossary-library">
    <nav class="glossary-filters" aria-label="筛选词条">
      <button v-for="item in filters" :key="item.id" type="button" class="glossary-filter"
        :aria-pressed="filter === item.id" @click="chooseFilter(item.id)">
        <i v-if="item.id === 'pending' && item.count" class="glossary-filter-dot" aria-hidden="true" />
        {{ item.label }} <span>{{ item.count }}</span>
      </button>
    </nav>

    <div class="glossary-toolbar">
      <button type="button" class="glossary-button" :disabled="glossary.extracting" @click="extract">
        {{ glossary.extracting ? '正在找词…' : '从日记找词' }}
      </button>
      <button type="button" class="glossary-button glossary-primary" @click="addOpen = true">＋ 手动加词</button>
    </div>

    <p v-if="revisionError" class="glossary-load-error" role="alert">
      {{ revisionError }} <button type="button" class="p3-link" @click="loadRevisions">重试</button>
    </p>
    <div ref="board" class="glossary-board" role="region" aria-label="词条卡片" tabindex="0">
      <ul v-if="visibleEntries.length" class="glossary-grid">
        <li v-for="entry in visibleEntries" :key="entry.key">
          <button type="button" :class="['glossary-tile', 'is-' + entry.group]" aria-haspopup="dialog" @click="openDetail(entry)">
            <span class="tile-state">{{ labels[entry.group] }}</span>
            <strong class="tile-word">{{ entry.title }}</strong>
            <span class="tile-preview">{{ entry.description }}</span>
          </button>
        </li>
      </ul>
      <p v-else class="glossary-empty" role="status">
        {{ glossary.loading || revisionsLoading ? '正在载入词条…' : '这里还没有词条。' }}
      </p>
    </div>

    <DetailSheet :open="addOpen || !!selected" :title="addOpen ? '手动加词' : selected?.title"
      :subtitle="selected ? labels[selected.group] : undefined" @close="closeDetail">
      <form v-if="addOpen" class="glossary-add-form" @submit.prevent="submitAdd">
        <label>词条<input v-model="addDraft.term" required placeholder="例如：小蓝"></label>
        <label>别名（选填）<input v-model="addDraft.aliasesText" placeholder="多个别名用顿号隔开"></label>
        <label>释义<textarea v-model="addDraft.description" required rows="3" placeholder="这个词对你来说指什么" /></label>
        <div class="glossary-add-actions">
          <button type="button" class="glossary-button" @click="closeDetail">取消</button>
          <button type="submit" class="glossary-button glossary-primary" :disabled="actionBusy">加入词典</button>
        </div>
      </form>
      <GlossaryRevisionDetail v-else-if="selected?.card" :card="selected.card" :busy="actionBusy"
        :error="detailError" @decide="decideRevision" @open-source="openSource" />
      <TermCard v-else-if="selected?.term" :key="selected.key" class="glossary-term-detail"
        :term="selected.term" :group="selected.group" :busy="actionBusy" :show-title="false"
        @confirm="updateTerm(selected.term, 'confirm')"
        @save="value => updateTerm(selected.term, 'update', value)"
        @dismiss="updateTerm(selected.term, selected.group === 'dismissed' ? 'remove' : 'dismiss')"
        @open-source="term => openSource(term.source_record_id, term.id)" />
    </DetailSheet>
  </div>
</template>

<style scoped>
.glossary-library {
  display: grid; grid-template-columns: minmax(0, 1fr) auto;
  align-items: start; gap: 10px 12px; min-width: 0;
}
.glossary-filters, .glossary-toolbar { display: flex; flex-wrap: wrap; gap: 6px; }
.glossary-filter, .glossary-button {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 36px; padding: 5px 9px; border: 1px solid #bdcde0; border-radius: 4px;
  background: #fcfdff; color: #2e4b70; font-size: 13px; font-weight: 700;
}
.glossary-filter span { color: #526983; font-size: 11px; font-variant-numeric: tabular-nums; }
.glossary-filter-dot { width: 7px; height: 7px; border-radius: 50%; background: #ff2e63; box-shadow: 0 0 6px #ff2e6399; flex-shrink: 0; }
.glossary-filter[aria-pressed="true"] { border-color: #6a97c9; background: #e5f0ff; color: #163e73; }
.glossary-filter[aria-pressed="true"] span { color: #244e84; }
.glossary-button:hover:not(:disabled), .glossary-filter:hover { background: #e8f1ff; }
.glossary-button.glossary-primary { background: #174896; border-color: #174896; color: #fff; }
.glossary-button.glossary-primary:hover:not(:disabled) { background: #103973; }
.glossary-button:disabled { opacity: .65; cursor: wait; }
.glossary-library button:focus-visible, .glossary-board:focus-visible,
.glossary-add-form button:focus-visible, .glossary-add-form :is(input, textarea):focus-visible {
  outline: 2px solid #1d5cac; outline-offset: 2px;
}
.glossary-board {
  grid-column: 1 / -1; min-width: 0; min-height: 6rem; max-height: clamp(12rem, 46dvh, 21rem); overflow: auto;
  scrollbar-width: thin; scrollbar-gutter: stable; padding: 7px;
  background: #e7eef6; border: 1px solid #ccd9e8; border-radius: 5px;
}
.glossary-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 9.25rem), 1fr)); gap: 7px;
  margin: 0; padding: 0; list-style: none;
}
.glossary-grid li { min-width: 0; }
.glossary-tile {
  display: grid; grid-template-rows: auto auto auto; align-content: start; gap: 3px;
  min-width: 0; width: 100%; height: 100%; min-height: 78px; padding: 7px 9px; text-align: left;
  border: 1px solid #bdcde0; border-top-width: 2px; border-radius: 4px; background: #fbfdff; color: #182e4e;
}
.glossary-tile.is-revision { border-top-color: #548cbb; background: #f3f8ff; }
.glossary-tile.is-pending { border-top-color: #ab8152; }
.glossary-tile.is-dismissed { background: #f3f5f8; }
.glossary-tile:hover { border-color: #628fc1; background: #e9f3ff; }
.tile-state { color: #45627e; font-size: 11px; line-height: 1.3; font-weight: 700; }
.is-revision .tile-state { color: #225f99; }
.is-pending .tile-state { color: #77542c; }
.tile-word { font-size: 15px; font-weight: 800; }
.tile-preview { font-size: 12px; color: #405977; }
.tile-word, .tile-preview { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.glossary-empty, .glossary-load-error { margin: 8px; font-size: 13px; color: #405977; }
.glossary-load-error { grid-column: 1 / -1; color: #8d2458; }
.glossary-add-form { display: grid; gap: 13px; }
.glossary-add-form label { display: grid; gap: 5px; color: #314e70; font-size: 13px; font-weight: 700; }
.glossary-add-form :is(input, textarea) {
  width: 100%; min-width: 0; min-height: 42px; padding: 8px 11px;
  border: 1px solid #b7c7db; border-radius: 4px; background: #fbfdff; color: #172d4b; font-size: 14px;
}
.glossary-add-form textarea { resize: vertical; }
.glossary-add-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; }
.glossary-add-actions button, .glossary-term-detail :deep(.term-btn) { min-height: 44px; }
.glossary-term-detail { overflow-wrap: anywhere; }
.glossary-term-detail :deep(.term-actions) { flex-wrap: wrap; }
@media (max-width: 760px) {
  .glossary-library { grid-template-columns: minmax(0, 1fr); }
  .glossary-toolbar { grid-row: 1; }
  .glossary-grid { grid-template-columns: repeat(auto-fill, minmax(min(100%, 7.375rem), 1fr)); }
}
</style>
