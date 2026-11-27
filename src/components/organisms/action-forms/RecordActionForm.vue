<script setup>
import { computed, ref, useId, watch } from 'vue'
import { CONTENT_TYPES, ALL_MOODS, normalizeContentType, typeMap } from '@/constants/tags'
import { useGrowthStore } from '@/stores/growth'
import GrowthReviewFields from './GrowthReviewFields.vue'
import RecordTodoLinks from './RecordTodoLinks.vue'
import { buildRecordSubmission, resetEmbeddingSuggestion, embeddingEnabledOf, indexPolicyVersionOf } from '@/utils/recordIndexing'

const props = defineProps({ proposal: { type: Object, required: true }, expanded: Boolean, hideActions: Boolean })
const emit = defineEmits(['save', 'cancel', 'dirty'])
const growth = useGrowthStore()
const fieldId = useId()
const detailFields = [
  { key: 'title', label: '标题', mark: 'Aa' },
  { key: 'summary', label: '摘要', mark: '≡' },
  { key: 'moods', label: '情绪', mark: '◇' },
]
const payload = ref({})
const tagDrafts = ref([])
const section = ref('content')
const index = ref(0)
const activeDetail = ref('')
const showIndexHelp = ref(false)
const scoreError = ref('')
const rawContent = computed(() => payload.value.recordDraft?.rawContent || '')
const draft = computed(() => payload.value.recordDraft || {})
const segments = computed(() => draft.value.segments || [])
const segment = computed(() => segments.value[index.value])
const isAssisted = computed(() => draft.value.mode === 'AI_ASSISTED')
const canLinkTodos = computed(() => props.expanded && isAssisted.value)
const todoSuggestionCount = computed(() => (props.expanded && draft.value.todoSuggestions?.length) || todoResolutions.value.length)
watch(() => props.proposal?.id, () => {
  section.value = 'content'
  index.value = 0
  scoreError.value = ''
})
watch(() => segments.value.length, length => {
  if (index.value >= length) index.value = Math.max(0, length - 1)
})
watch([section, index, () => props.proposal?.id], () => {
  activeDetail.value = ''
  showIndexHelp.value = false
})
const todoResolutions = computed(() => payload.value.todoResolutions || draft.value.todoResolutions || [])
const preparationStatus = computed(() => String(draft.value.preparationStatus || '').toUpperCase())
const running = computed(() => preparationStatus.value === 'RUNNING')
const fallbackReason = computed(() => draft.value.preparationError || props.proposal.error_message || props.proposal.errorMessage || props.proposal.preview?.description || 'AI 整理未能完成')
const growthAxes = computed(() => growth.axesDefinition?.axes || draft.value.growthAxes || draft.value.growth_axes || [])
const supportsGrowthReview = computed(() => draft.value.mode === 'AI_ASSISTED' && growthAxes.value.length === 5 && !!growth.config)
const reviewMin = computed(() => Number(growth.config?.review_min ?? growth.config?.reviewMin ?? NaN))
const reviewMax = computed(() => Number(growth.config?.review_max ?? growth.config?.reviewMax ?? NaN))
const aiSuggestionMin = computed(() => Number(growth.config?.ai_suggestion_min ?? growth.config?.aiSuggestionMin ?? NaN))
const aiSuggestionMax = computed(() => Number(growth.config?.ai_suggestion_max ?? growth.config?.aiSuggestionMax ?? NaN))
const growthSuggestions = computed(() => {
  const existing = draft.value.growthSuggestions || draft.value.growth_suggestions || []
  const byId = new Map(existing.map(item => [item.dimensionId ?? item.dimension_id, item]))
  return growthAxes.value.map(axis => {
    const suggestion = byId.get(axis.id) || {}
    return {
      dimensionId: axis.id,
      name: axis.name,
      description: axis.description,
      points: Number(suggestion.points ?? 0),
      reason: suggestion.reason || '',
    }
  })
})
const growthDefinitionChanged = computed(() => {
  if (draft.value.mode !== 'AI_ASSISTED') return false
  const suggestions = draft.value.growthSuggestions || draft.value.growth_suggestions || []
  if (!Array.isArray(suggestions) || suggestions.length === 0) return false
  const candidateVersion = Number(draft.value.axesVersion ?? draft.value.axes_version ?? -1)
  const currentVersion = Number(growth.axesDefinition?.version ?? -2)
  return candidateVersion < 0 || currentVersion < 0 || candidateVersion !== currentVersion
})

function clone(value) { return JSON.parse(JSON.stringify(value ?? {})) }
// 只在换卡或准备状态变化时重建本地草稿：准备轮询会用同一张卡的新对象刷新 proposal，
// 若按对象深度监听，会把用户刚勾选的记忆开关/改过的字段重置回服务端值。
watch(
  [
    () => props.proposal?.id,
    () => props.proposal?.preparationStatus,
    () => props.proposal?.preparation_status,
    () => props.proposal?.payload?.recordDraft?.preparationStatus,
    () => props.proposal?.preview?.recordDraft?.preparationStatus,
  ],
  () => {
    payload.value = buildRecordSubmission(props.proposal?.payload)
    payload.value.recordDraft ||= buildRecordSubmission({ recordDraft: props.proposal?.preview?.recordDraft }).recordDraft || {}
    for (const segment of payload.value.recordDraft?.segments || []) {
      segment.contentType = normalizeContentType(segment.contentType)
    }
    tagDrafts.value = (payload.value.recordDraft?.segments || []).map(segment => tagsText(segment.tags))
  },
  { immediate: true },
)

growth.fetchAxes().catch(() => {})

function updateSegment(index, key, value) {
  if (props.expanded) emit('dirty')
  const next = clone(payload.value)
  const changed = next.recordDraft.segments[index][key] !== value
  next.recordDraft.segments[index][key] = value
  if (key === 'contentType') next.recordDraft.segments[index].todoEnabled = value === 'todo'
  if (key === 'text') {
    if (changed) next.recordDraft.segments[index] = resetEmbeddingSuggestion(next.recordDraft.segments[index])
    next.recordDraft.finalContent = next.recordDraft.segments.map(segment => segment.text).join('\n')
  }
  payload.value = next
}
function updateFinalContent(value) {
  if (props.expanded) emit('dirty')
  const next = clone(payload.value)
  next.recordDraft.finalContent = value
  if (next.recordDraft.segments?.length === 1 && next.recordDraft.segments[0].text !== value) {
    next.recordDraft.segments[0] = resetEmbeddingSuggestion({ ...next.recordDraft.segments[0], text: value })
  }
  payload.value = next
}
function tagsText(tags) { return Array.isArray(tags) ? tags.join(', ') : '' }
function setTodoLinks(resolutions) {
  const next = clone(payload.value)
  next.todoResolutions = resolutions
  if (resolutions.length) (next.recordDraft.segments || []).forEach(s => { s.todoEnabled = false })
  payload.value = next
  if (props.expanded) emit('dirty')
}
function setTags(index, value) {
  tagDrafts.value[index] = value
  updateSegment(index, 'tags', value.split(/[,，\n]/).map(tag => tag.trim()).filter(Boolean))
}
function updateGrowthSuggestion(dimensionId, key, value) {
  scoreError.value = ''
  if (!supportsGrowthReview.value || running.value || growthDefinitionChanged.value) return
  if (props.expanded) emit('dirty')
  const next = clone(payload.value)
  const draft = next.recordDraft
  const current = draft.growthSuggestions || draft.growth_suggestions || []
  if (current.length === 0) {
    const version = Number(growth.axesDefinition?.version)
    if (!Number.isSafeInteger(version) || version < 0) return
    draft.axesVersion = version
    delete draft.axes_version
  }
  const byId = new Map(current.map(item => [item.dimensionId ?? item.dimension_id, { ...item }]))
  const existing = byId.get(dimensionId) || { dimensionId, points: 0, reason: '' }
  existing[key] = key === 'points' ? Number(value) : value
  byId.set(dimensionId, existing)
  draft.growthSuggestions = growthAxes.value.map(axis => byId.get(axis.id) || { dimensionId: axis.id, points: 0, reason: '' })
  delete draft.growth_suggestions
  payload.value = next
}
function submit() {
  if (running.value) return
  if (growthDefinitionChanged.value) {
    section.value = 'growth'
    return
  }
  if (supportsGrowthReview.value && growthSuggestions.value.some(({ points }) =>
    !Number.isInteger(points) || points < reviewMin.value || points > reviewMax.value
  )) {
    section.value = 'growth'
    scoreError.value = `成长分数须为 ${reviewMin.value}–${reviewMax.value} 的整数。`
    return
  }
  const next = buildRecordSubmission(payload.value)
  if (Array.isArray(next.todoResolutions)) next.todoResolutions = next.todoResolutions.map(({ todoId, suggestionId, action, status }) => ({ todoId, suggestionId, action, status }))
  if (next.recordDraft.mode === 'ONLY_SAVE') {
    next.recordDraft.growthSuggestions = []
    delete next.recordDraft.growth_suggestions
  } else if (supportsGrowthReview.value) {
    const existing = next.recordDraft.growthSuggestions || next.recordDraft.growth_suggestions || []
    const byId = new Map(existing.map(item => [item.dimensionId ?? item.dimension_id, item]))
    next.recordDraft.growthSuggestions = existing.length
      ? growthAxes.value.map(axis => byId.get(axis.id) || { dimensionId: axis.id, points: 0, reason: '' })
      : []
    delete next.recordDraft.growth_suggestions
  }
  emit('save', next)
}
defineExpose({ submit })
</script>


<template>
  <form class="record-action-form" :class="{ 'record-editor-expanded': expanded }" novalidate @submit.prevent="submit">
    <p v-if="running" class="record-preparing" role="status">正在准备整理结果…</p>
    <div v-else-if="preparationStatus === 'SAVE_ONLY'" class="record-preparing" role="status">
      {{ fallbackReason }}。本次建议仅保存，确认后不会加入记忆。
    </div>

    <div v-if="supportsGrowthReview || growthDefinitionChanged || canLinkTodos || todoSuggestionCount" class="record-review-switch" role="group" aria-label="审核内容">
      <button type="button" :aria-pressed="section === 'content'" @click="section = 'content'">
        正文<span v-if="segments.length > 1">{{ segments.length }} 段</span>
      </button>
      <button v-if="supportsGrowthReview || growthDefinitionChanged" type="button" :aria-pressed="section === 'growth'" @click="section = 'growth'">
        成长<span v-if="growthDefinitionChanged || scoreError">待检查</span>
        <span v-else>{{ growthSuggestions.filter(item => item.points > 0).length }} 维有贡献</span>
      </button>
      <button v-if="canLinkTodos || todoSuggestionCount" type="button" :aria-pressed="section === 'todo'" @click="section = 'todo'">
        待办<span v-if="todoSuggestionCount">{{ todoSuggestionCount }}</span>
      </button>
    </div>

    <section v-if="section === 'content'" class="record-review-content" aria-label="正文与片段">
      <nav v-if="segments.length > 1" class="record-segment-picker" aria-label="选择片段">
        <button v-for="(item, position) in segments" :key="item.draftId || position" type="button"
          :aria-pressed="index === position" @click="index = position">
          <span class="record-segment-number">{{ position + 1 }}</span>
          <span class="record-segment-preview">
            <strong>{{ item.title || item.text || '空片段' }}</strong>
            <small>{{ typeMap[item.contentType] || '随记' }}<template v-if="isAssisted"> / {{ item.memoryEnabled === false ? '未授权' : embeddingEnabledOf(item) ? '联想检索' : '跳过索引' }}</template></small>
          </span>
        </button>
      </nav>

      <label v-if="!segment" class="record-field record-body-field">
        正文<textarea :value="draft.finalContent" maxlength="2000" rows="3" :disabled="running" @input="updateFinalContent($event.target.value)" />
      </label>
      <fieldset v-else :key="segment.draftId || index" class="record-segment">
        <label v-if="segments.length === 1" class="record-field record-body-field">
          正文<textarea :value="draft.finalContent" maxlength="2000" rows="3" :disabled="running" @input="updateFinalContent($event.target.value)" />
        </label>
        <label v-else class="record-field record-body-field">
          片段文字<textarea :value="segment.text" maxlength="2000" rows="3" :disabled="running" @input="updateSegment(index, 'text', $event.target.value)" />
        </label>
        <fieldset class="record-category" :disabled="running">
          <legend>分类</legend>
          <div class="record-category-choices">
            <label v-for="item in CONTENT_TYPES" :key="item.key">
              <input type="radio" :name="`${fieldId}-category`" :value="item.key" :checked="(segment.contentType || 'note') === item.key"
                @change="updateSegment(index, 'contentType', item.key)">
              <span>{{ item.label }}</span>
            </label>
          </div>
        </fieldset>
        <div class="record-quick-fields">
          <label class="record-field record-tags">自由标签
            <input :value="tagDrafts[index]" maxlength="500" placeholder="用逗号分隔" :disabled="running" @input="setTags(index, $event.target.value)">
          </label>
          <div v-if="draft.mode === 'AI_ASSISTED'" class="record-indexing-options">
            <div class="record-indexing-tools">
              <label class="record-index-switch">
                <span>联想检索 <small aria-hidden="true">{{ embeddingEnabledOf(segment) ? '参与' : '跳过' }}</small></span>
                <input type="checkbox" role="switch" aria-label="参与联想检索" :checked="embeddingEnabledOf(segment)" :disabled="running"
                  :aria-describedby="segment.memoryEnabled === false ? `${fieldId}-index-denied` : undefined"
                  @change="updateSegment(index, 'embeddingEnabled', $event.target.checked)">
                <span class="record-index-track" aria-hidden="true" />
              </label>
              <button class="record-index-help-button" type="button" aria-label="联想检索说明" :aria-expanded="showIndexHelp"
                :aria-controls="`${fieldId}-index-help`" @click="showIndexHelp = !showIndexHelp"><span aria-hidden="true">?</span></button>
            </div>
            <p v-if="segment.memoryEnabled === false" :id="`${fieldId}-index-denied`" class="record-indexing-denied">未授权 · 不可供 AI 查询</p>
            <div v-show="showIndexHelp" :id="`${fieldId}-index-help`" class="record-indexing-help">
              <b>{{ segment.embeddingReason || '开启后可通过相似内容找到这段记录。' }}</b>
              <p v-if="segment.memoryEnabled === false">索引开关不会改变此片段的授权。</p>
              <p v-else-if="indexPolicyVersionOf(draft) === 1 && segment.memoryEnabled === true">跳过索引后，仍可在对话中按需查询。</p>
              <p v-else>确认保存后在后台加入记忆，完成后可用于检索。</p>
            </div>
          </div>
        </div>
        <label v-if="segment.contentType === 'todo' && draft.mode === 'AI_ASSISTED'" class="record-todo-consent"><input type="checkbox" :checked="!!segment.todoEnabled" :disabled="running" @change="updateSegment(index, 'todoEnabled', $event.target.checked)"><span><b>保存后加入侧栏待办</b><small>取消勾选则只保留记录，不登记为待办。</small></span></label>
        <div v-if="expanded" class="record-details">
          <div class="record-detail-tools" role="group" aria-label="片段细节">
            <button v-for="item in detailFields" :key="item.key" type="button" :aria-expanded="activeDetail === item.key"
              :aria-controls="`${fieldId}-detail-editor`" @click="activeDetail = activeDetail === item.key ? '' : item.key">
              <span class="record-detail-mark" aria-hidden="true">{{ item.mark }}</span>{{ item.label }}<small v-if="item.key === 'moods' && segment.moods?.length">{{ segment.moods.length }}</small>
            </button>
          </div>
          <div v-show="activeDetail" :id="`${fieldId}-detail-editor`" class="record-detail-editor">
            <label v-if="activeDetail === 'title'" class="record-field"><span class="record-sr-only">标题</span><input :value="segment.title" maxlength="100" placeholder="输入片段标题" :disabled="running" @input="updateSegment(index, 'title', $event.target.value)"></label>
            <label v-else-if="activeDetail === 'summary'" class="record-field"><span class="record-sr-only">摘要</span><textarea :value="segment.summary" maxlength="500" rows="2" placeholder="概括这个片段" :disabled="running" @input="updateSegment(index, 'summary', $event.target.value)" /></label>
            <div v-else-if="activeDetail === 'moods'" class="record-moods" role="group" aria-label="选择情绪"><button v-for="mood in ALL_MOODS" :key="mood.key" type="button" :aria-pressed="(segment.moods || []).includes(mood.key)" :disabled="running" @click="updateSegment(index, 'moods', (segment.moods || []).includes(mood.key) ? segment.moods.filter(m => m !== mood.key) : [...(segment.moods || []), mood.key])">{{ mood.label }}</button></div>
          </div>
        </div>
      </fieldset>
      <details class="record-source">
        <summary>查看原始输入</summary>
        <pre class="record-original">{{ rawContent }}</pre>
      </details>
    </section>

    <section v-else-if="section === 'growth'" class="record-growth" aria-label="本条记录的成长贡献">
      <p v-if="growthDefinitionChanged" class="record-growth-stale" role="alert">五维定义已变化，请重新整理这条记录再确认。</p>
      <p v-if="scoreError" class="record-growth-stale" role="alert">{{ scoreError }}</p>
      <GrowthReviewFields v-if="supportsGrowthReview" :items="growthSuggestions" :min="reviewMin" :max="reviewMax"
        :score-disabled="running || growthDefinitionChanged" :reason-disabled="running || growthDefinitionChanged"
        @change="(position, key, value) => updateGrowthSuggestion(growthSuggestions[position].dimensionId, key, value)" />
      <details v-if="supportsGrowthReview" class="record-extra">
        <summary>分值规则</summary>
        <p class="record-growth-note">AI 建议 {{ aiSuggestionMin }}–{{ aiSuggestionMax }} 分，你可调整为 {{ reviewMin }}–{{ reviewMax }} 分。根据本条记录的具体进展填写，记录就绪后入账。</p>
      </details>
    </section>

    <section v-else-if="section === 'todo'" aria-label="关联待办">
      <RecordTodoLinks v-if="canLinkTodos" :suggestions="draft.todoSuggestions || []"
        :resolutions="todoResolutions" @change="setTodoLinks" />
      <div v-for="(resolution, position) in (expanded ? [] : todoResolutions)" :key="resolution.suggestionId || resolution.todoId || position" class="record-todo-resolution">
        <b>{{ resolution.todoTitle || resolution.title || '关联待办' }}</b>
        <span>{{ resolution.action === 'dismissed' ? '本次忽略' : '确认状态：' + (resolution.status || '维持当前状态') }}</span>
      </div>
    </section>

    <div v-if="!hideActions" class="record-form-actions">
      <button type="button" @click="emit('cancel')">返回</button>
      <button type="submit" :disabled="running">确认保存</button>
    </div>
  </form>
</template>

<style scoped src="@/assets/styles/record-review-form.css"></style>
