<script setup>
import { computed, ref } from 'vue'
import { useAiUsageStore } from '@/stores/aiUsage'
import { useDialogFocus } from '@/composables/useDialogFocus'
import { PETS } from '@/utils/petCatalog'
import { SCENES, sceneLabel, STATUS_LABELS, usageCaption, formatCount, formatCredits } from '@/utils/aiUsage'
import PetTaskDetail from './PetTaskDetail.vue'
defineProps({ placement:Object })
const usage = useAiUsageStore()
const state = usage.data
const root = ref(null)
const close = () => { state.panelOpen = false }
useDialogFocus(() => state.panelOpen, root, '.usage-close', close)
const detailMode = computed(() => state.detail || state.detailLoading || state.detailError)
const periods = [{id:'today',label:'今天'},{id:'month',label:'本月'},{id:'all',label:'累计'},{id:'custom',label:'日期范围'}]
const time = value => value ? new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}) : '时间未知'
function period(id) { state.filters.period = id; if (id !== 'custom') usage.loadPanel() }
function resetFilters() { Object.assign(state.filters,{scene:'',provider:'',model:''}); usage.loadPanel() }
</script>
<template>
  <div class="pet-panel-shade" @click="close" />
  <section ref="root" class="usage-panel pet-paper" :style="placement" role="dialog" aria-modal="true" aria-labelledby="usage-panel-title" data-usage-dialog tabindex="-1">
    <header class="pet-paper-header"><div><small>看见每一次使用</small><h2 id="usage-panel-title">AI 用量</h2></div><button class="usage-close" aria-label="关闭 AI 用量" @click="close">×</button></header>
    <div class="usage-scroll">
      <PetTaskDetail v-if="detailMode" />
      <template v-else>
        <nav class="usage-periods" aria-label="统计时间"><button v-for="item in periods" :key="item.id" :aria-pressed="state.filters.period === item.id" @click="period(item.id)">{{ item.label }}</button></nav>
        <form v-if="state.filters.period === 'custom'" class="usage-dates" @submit.prevent="usage.loadPanel()"><label>开始日期<input v-model="state.filters.from" type="date" required /></label><label>结束日期<input v-model="state.filters.to" type="date" :min="state.filters.from" required /></label><button type="submit" :disabled="state.loading">查询</button></form>
        <div v-if="state.error" class="usage-message usage-error" role="alert">{{ state.error }}<button :disabled="state.loading" @click="usage.loadPanel()">重新读取</button></div>
        <div v-if="state.loading && !state.summary" class="usage-message" role="status">正在读取用量…</div>
        <template v-if="state.summary">
          <section class="usage-overview" aria-label="服务器用量汇总" :aria-busy="state.loading"><div class="usage-total"><span>已知 Token</span><strong>{{ formatCount(state.summary.total_tokens) }}</strong></div><p class="usage-token-split">输入 {{ formatCount(state.summary.input_tokens) }}<span />输出 {{ formatCount(state.summary.output_tokens) }}</p><dl class="usage-counts"><div><dt>任务</dt><dd>{{ formatCount(state.summary.task_count) }}</dd></div><div><dt>已确认请求</dt><dd>{{ formatCount(state.summary.request_count) }}</dd></div><div><dt>用量未知</dt><dd>{{ formatCount(state.summary.unknown_count) }}</dd></div><div><dt>统计不完整</dt><dd>{{ formatCount(state.summary.incomplete_count) }}</dd></div></dl><p v-if="state.summary.active_count" class="usage-active">正在处理 {{ state.summary.active_count }} 个调用，用量待回传</p></section>
          <div v-if="state.summary.unknown_count || state.summary.incomplete_count" class="usage-gap">已知 Token 是可确认的合计，缺失部分没有按 0 计入。</div>
          <section v-if="state.summary.credits?.length" class="usage-credits" aria-label="各渠道积分"><h3>各渠道消耗</h3><div v-for="credit in state.summary.credits" :key="`${credit.channel_key}:${credit.unit}`"><span>{{ credit.channel_name || '未命名渠道' }}</span><strong>{{ formatCredits(credit.amount) }} <small>{{ credit.unit || '积分' }}</small></strong></div><p>按计费渠道分别列出，不换算、不混合相加。</p></section>
        </template>
        <details class="usage-filters"><summary>筛选功能与模型<span v-if="state.filters.scene || state.filters.provider || state.filters.model">已筛选</span></summary><form @submit.prevent="usage.loadPanel()"><label>功能<select v-model="state.filters.scene" aria-label="功能"><option value="">全部功能</option><option v-for="(label,id) in SCENES" :key="id" :value="id">{{ label }}</option></select></label><label>模型厂商<select v-model="state.filters.provider" aria-label="模型厂商"><option value="">全部厂商</option><option v-for="pet in PETS" :key="pet.id" :value="pet.provider">{{ pet.name }}</option></select></label><label class="usage-model-filter">模型名称<input v-model="state.filters.model" placeholder="输入完整模型名称" /></label><div><button type="button" @click="resetFilters">清除</button><button class="usage-filter-apply" type="submit" :disabled="state.loading">应用筛选</button></div></form></details>
        <section class="usage-history" aria-labelledby="usage-history-title"><header><h3 id="usage-history-title">用量记录</h3><button :disabled="state.loading" @click="usage.loadPanel()">{{ state.loading ? '刷新中…' : '刷新' }}</button></header><p v-if="state.summary && !state.error && !state.tasks.length && !state.loading" class="usage-message">{{ state.filters.scene || state.filters.provider || state.filters.model ? '没有符合筛选条件的调用。' : '这个时间范围还没有 AI 调用记录。' }}</p><button v-for="task in state.tasks" :key="task.id" class="usage-task" @click="usage.openDetail(task.id)"><span class="usage-task-main"><b>{{ task.label || sceneLabel(task.scene) }}</b><span class="usage-status" :data-status="task.status">{{ STATUS_LABELS[task.status] || task.status }}</span><small>{{ time(task.started_at) }}<i />{{ task.model || '未报告模型' }}</small></span><span class="usage-task-value">{{ usageCaption(task) }}<small>{{ formatCount(task.request_count) }} 次请求 <span aria-hidden="true">›</span></small></span></button><button v-if="state.nextCursor" class="usage-more" :disabled="state.moreLoading || state.loading" @click="usage.loadMore()">{{ state.moreLoading ? '读取中…' : '加载更多记录' }}</button></section>
        <footer class="usage-footnote"><p>Asia/Shanghai 自然日。累计从功能启用开始，历史不作估算。</p><p v-if="state.summary?.since">统计起点 {{ time(state.summary.since) }}</p></footer>
      </template>
    </div>
  </section>
</template>
<style src="./usage-panel.css"></style>
