<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  items: { type: Array, required: true },
  min: Number,
  max: Number,
  scoreDisabled: Boolean,
  reasonDisabled: Boolean,
})
const emit = defineEmits(['change'])
const activeId = ref(null)
const activeIndex = computed(() => {
  const selected = props.items.findIndex(item => item.dimensionId === activeId.value)
  if (selected >= 0) return selected
  const suggested = props.items.findIndex(item => Number(item.points) > 0)
  return suggested >= 0 ? suggested : 0
})
const active = computed(() => props.items[activeIndex.value])
const points = computed(() => Number(active.value?.points) || 0)
function stepScore(amount) {
  const next = Math.trunc(points.value) + amount
  emit('change', activeIndex.value, 'points', Math.min(props.max ?? Infinity, Math.max(props.min ?? -Infinity, next)))
}
</script>

<template>
  <div v-if="active" class="growth-review-fields">
    <div class="growth-axis-picker" role="group" aria-label="成长维度">
      <button v-for="item in items" :key="item.dimensionId" type="button"
        :aria-pressed="item.dimensionId === active.dimensionId" @click="activeId = item.dimensionId">
        <span>{{ item.name }}</span>
        <strong>{{ Number(item.points) > 0 ? '+' : '' }}{{ item.points }}</strong>
      </button>
    </div>
    <div :key="active.dimensionId" class="growth-axis-editor">
      <div class="growth-score" role="group" :aria-label="`调整${active.name}分数`">
        <button type="button" :aria-label="`减少${active.name}分数`" :disabled="scoreDisabled || points <= (min ?? -Infinity)" @click="stepScore(-1)">−</button>
        <input :value="active.points" type="number" :min="min" :max="max" step="1" :disabled="scoreDisabled"
          inputmode="numeric"
          :aria-label="`${active.name}成长分数`" @input="emit('change', activeIndex, 'points', $event.target.value)">
        <button type="button" :aria-label="`增加${active.name}分数`" :disabled="scoreDisabled || points >= (max ?? Infinity)" @click="stepScore(1)">+</button>
      </div>
      <label class="growth-evidence">
        <span>依据</span>
        <span class="growth-evidence-line">
          <span class="growth-evidence-sizing" aria-hidden="true">{{ `${active.reason ?? ''}\u00a0` }}</span>
          <textarea class="growth-evidence-input" :value="active.reason" maxlength="500" rows="1" :disabled="reasonDisabled"
            :aria-label="`${active.name}贡献原因`" :placeholder="active.description || '记下这次具体进展'"
            @input="emit('change', activeIndex, 'reason', $event.target.value)" />
        </span>
      </label>
    </div>
  </div>
</template>

<style scoped>
.growth-review-fields { display: grid; gap: 6px; min-width: 0; }
.growth-axis-picker { position: relative; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); }
.growth-axis-picker::before { position: absolute; inset: 21px 10% auto; height: 1px; background: var(--review-line, #7092b488); content: ''; }
.growth-axis-picker button { position: relative; display: grid; justify-items: center; align-content: start; gap: 6px; min-width: 0; min-height: 64px; padding: 2px 3px 3px; border: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; }
.growth-axis-picker button span { order: 1; font-size: 12px; line-height: 1.18; overflow-wrap: anywhere; }
.growth-axis-picker button strong { position: relative; isolation: isolate; display: grid; place-items: center; min-width: 38px; height: 38px; color: var(--review-accent, #78efff); font: italic 800 16px var(--font-display, sans-serif); font-variant-numeric: tabular-nums; }
.growth-axis-picker button strong::before { position: absolute; inset: 0; z-index: -1; background: var(--review-recess, #243a5b); clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%); content: ''; transition: background .2s, transform .26s cubic-bezier(.2,.86,.28,1); }
.growth-axis-picker button:hover strong::before { transform: rotate(14deg) scale(1.06); }
.growth-axis-picker button[aria-pressed=true] strong { color: #13363a; }
.growth-axis-picker button[aria-pressed=true] strong::before { background: #98e9e2; transform: rotate(14deg) scale(1.1); }
.growth-axis-picker button[aria-pressed=true] span { font-weight: 750; }
.growth-axis-editor { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: clamp(8px, 3vw, 20px); max-width: 720px; animation: growth-evidence-in .23s cubic-bezier(.2,.86,.28,1) both; }
.growth-score { display: grid; grid-template-columns: 34px 36px 34px; align-items: stretch; }
.growth-score button { position: relative; isolation: isolate; min-height: 44px; padding: 0; border: 0; background: transparent; color: #123956; font: 750 19px var(--font-display, sans-serif); cursor: pointer; }
.growth-score button::before { position: absolute; z-index: -1; inset: 9px 0; background: #bcebe7; clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%); content: ''; }
.growth-score button:hover:not(:disabled)::before { background: #94e4da; }
.growth-score button:disabled { cursor: default; }
.growth-score button:disabled::before { background: #dbe6ef; }
.growth-score input { width: 100%; padding: 0; border: 0; border-radius: 0; appearance: textfield; background: transparent; color: inherit; font: 750 17px var(--font-display, sans-serif); font-variant-numeric: tabular-nums; text-align: center; }
.growth-score input::-webkit-inner-spin-button, .growth-score input::-webkit-outer-spin-button { margin: 0; appearance: none; }
.growth-evidence { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: 7px; min-width: 0; }
.growth-evidence > span:first-child { padding-block-start: 14px; font-size: 12px; font-weight: 650; }
.growth-evidence-line { position: relative; display: grid; width: 100%; min-width: 0; min-height: 44px; border-bottom: 1px dashed var(--review-line, #7395b8); }
.growth-evidence-line:focus-within { border-bottom-color: #007598; border-bottom-style: solid; box-shadow: 0 1px #007598; }
.growth-evidence-sizing, .growth-evidence textarea { box-sizing: border-box; width: 100%; padding: 9px 1px; font: inherit; font-size: 16px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
.growth-evidence-sizing { visibility: hidden; max-height: 122px; overflow: hidden; }
.growth-evidence textarea { position: absolute; inset: 0; height: 100%; border: 0; border-radius: 0; background: transparent; color: inherit; resize: none; }
.growth-evidence textarea::placeholder { color: inherit; opacity: .66; }
.growth-axis-picker button:focus-visible, .growth-score :is(button, input):focus-visible { outline: 2px solid #4386bc; outline-offset: 2px; }
.growth-evidence textarea:focus { outline: none; }
@keyframes growth-evidence-in { from { opacity: .5; transform: translateX(6px); } }
@media (prefers-reduced-motion: reduce) {
  .growth-axis-picker button strong::before { transition: none; }
  .growth-axis-editor { animation: none; }
}
</style>
