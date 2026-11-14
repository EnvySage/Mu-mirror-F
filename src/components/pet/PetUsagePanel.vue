<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { isNavigationFailure, NavigationFailureType, useRouter } from 'vue-router'
import { useAiUsageStore } from '@/stores/aiUsage'
import { formatCount, formatCredits, sceneLabel, usageCaption } from '@/utils/aiUsage'
defineProps({ placement:Object })
const usage = useAiUsageStore(), router = useRouter(), root = ref(null), refreshing = ref(false)
const state = usage.data
const summary = computed(() => state.liveSummary)
const creditsOnly = computed(() => summary.value?.credits?.length && !Number(summary.value.total_tokens))
const firstCredit = computed(() => summary.value?.credits?.[0])
const recent = computed(() => state.recent.slice(0,3))
let previousFocus
function close(restoreFocus = false) {
  state.panelOpen = false
  if (restoreFocus && previousFocus?.isConnected) previousFocus.focus({preventScroll:true})
}
function outside(event) {
  if (!root.value?.contains(event.target) && !event.target.closest('.pet-toolbar')) close()
}
function escape(event) { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true) } }
async function refresh() { refreshing.value=true; try { await usage.poll({seed:true}) } finally { refreshing.value=false } }
async function navigate(event, task) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return
  event.preventDefault()
  const failure = await router.push({name:'aiUsage',query:task ? {task}: {}})
  if (!isNavigationFailure(failure,NavigationFailureType.aborted | NavigationFailureType.cancelled)) close()
}
const target = task => ({name:'aiUsage',query:task ? {task}: {}})
onMounted(() => {
  previousFocus = document.activeElement
  root.value?.querySelector('.usage-peek-close')?.focus({preventScroll:true})
  document.addEventListener('pointerdown',outside)
  document.addEventListener('keydown',escape,true)
})
onBeforeUnmount(() => { document.removeEventListener('pointerdown',outside); document.removeEventListener('keydown',escape,true) })
</script>
<template>
  <section ref="root" class="usage-peek" :style="placement" role="region" aria-label="AI 用量速览">
    <header><span><i aria-hidden="true" />今日用量</span><button class="usage-peek-close" aria-label="关闭用量速览" @click="close(true)">×</button></header>
    <template v-if="summary">
      <div class="usage-peek-totals">
        <div><span>{{ creditsOnly ? `${firstCredit.channel_name || '当前渠道'} · ${firstCredit.unit || '积分'}` : '已知 Token' }}</span><strong :class="{'is-credit-amount':creditsOnly}" :title="creditsOnly ? formatCredits(firstCredit.amount) : undefined">{{ creditsOnly ? formatCredits(firstCredit.amount) : formatCount(summary.total_tokens) }}</strong></div>
        <div><span>已确认请求</span><b>{{ formatCount(summary.request_count) }}<small>次</small></b></div>
      </div>
      <p v-if="summary.credits?.length && !creditsOnly" class="usage-peek-note">另有 {{ summary.credits.length }} 个渠道返回积分，详见完整用量。</p>
      <p v-if="creditsOnly && summary.credits.length > 1" class="usage-peek-note">另有 {{ summary.credits.length - 1 }} 个计费渠道，详见完整用量。</p>
      <p v-if="summary.unknown_count || summary.incomplete_count" class="usage-peek-note usage-peek-warning">{{ summary.unknown_count || 0 }} 次用量未知 · {{ summary.incomplete_count || 0 }} 项统计不完整</p>
      <p v-if="summary.active_count" class="usage-peek-note">{{ summary.active_count }} 项处理中，用量待回传</p>
    </template>
    <p v-else-if="!state.pollError" class="usage-peek-note" role="status">正在读取用量…</p>
    <p v-if="state.pollError" class="usage-peek-note usage-peek-warning" role="alert">用量暂时无法更新<button :disabled="refreshing" @click="refresh">{{ refreshing ? '读取中…' : '重试' }}</button></p>
    <div class="usage-peek-recent">
      <h3>最近调用</h3>
      <a v-for="task in recent" :key="task.id" :href="router.resolve(target(task.id)).href" @click="navigate($event,task.id)"><span>{{ task.label || sceneLabel(task.scene) }}</span><small :title="usageCaption(task)">{{ usageCaption(task) }}</small></a>
      <p v-if="!recent.length && summary" class="usage-peek-note">还没有 AI 调用记录</p>
    </div>
    <a class="usage-peek-all" :href="router.resolve(target()).href" @click="navigate($event)">查看完整用量<span aria-hidden="true">↗</span></a>
  </section>
</template>
<style scoped>
.usage-peek{position:fixed;z-index:63;width:300px;overflow:auto;padding:15px 17px 0;background:#0b2345f5;color:#eaf5ff;border:1px solid #759fc54d;border-radius:10px;box-shadow:0 10px 32px #02102c55;scrollbar-width:thin;animation:peek-enter .16s ease-out}
header{display:flex;align-items:center;justify-content:space-between;margin-bottom:16px}header>span{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:700;color:#c1d7ec}header i{width:5px;height:5px;background:#6bdddf;border-radius:50%}.usage-peek-close{width:26px;height:26px;color:#a7bfd7;font-size:21px;border-radius:5px}.usage-peek-close:hover{background:#ffffff0d;color:white}
.usage-peek-totals{display:flex;justify-content:space-between;gap:14px;align-items:flex-end}.usage-peek-totals>div{min-width:0}.usage-peek-totals>div:first-child{flex:1}.usage-peek-totals>div:last-child{flex:0 0 68px}.usage-peek-totals span{display:block;font-size:10px;color:#b0c5dd;margin-bottom:8px}.usage-peek-totals strong{font:700 40px/1 var(--font-display);letter-spacing:.01em;color:#a2eef4;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.usage-peek-totals strong.is-credit-amount{display:block;max-width:100%;font-size:26px;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.usage-peek-totals b{font:600 24px/1 var(--font-display);font-variant-numeric:tabular-nums}.usage-peek-totals b small{font:10px var(--font);color:#aabfd6;margin-left:5px}
.usage-peek-note{color:#a4bed9;font-size:10px;line-height:1.7;margin:9px 0 0;overflow-wrap:anywhere}.usage-peek-warning{color:#edce9e}.usage-peek-note button{color:inherit;text-decoration:underline;margin-left:8px;font-size:10px}
.usage-peek-recent{margin-top:18px;padding-top:12px;border-top:1px solid #8eb3d626}.usage-peek-recent h3{color:#9fb8d1;font-weight:400;font-size:10px;margin-bottom:6px}.usage-peek-recent>a{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:7px 0;color:#dae7f5;font-size:11px}.usage-peek-recent>a:hover{color:#a2eef4}.usage-peek-recent>a>span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.usage-peek-recent small{max-width:55%;color:#aac5e0;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.usage-peek-all{display:flex;justify-content:space-between;align-items:center;margin:12px -17px 0;padding:12px 17px;border-top:1px solid #8eb3d626;font-size:11px;color:#9ce7ed}.usage-peek-all:hover{background:#7bdce90a}.usage-peek-all span{font-size:15px}.usage-peek :is(a,button):focus-visible{outline:2px solid #91e8ee;outline-offset:3px}
@keyframes peek-enter{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}@media(prefers-reduced-motion:reduce){.usage-peek{animation:none}}
</style>
