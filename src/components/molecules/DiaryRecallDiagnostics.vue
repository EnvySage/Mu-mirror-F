<script setup>
import { computed, ref } from 'vue'
import { getDiaryRecallDiagnostics, getRun } from '@/api/chat'

const props = defineProps({ runId: { type: String, required: true } })
const diagnostics = ref(null)
const run = ref(null)
const trace = computed(() => diagnostics.value?.diary_recall)
const runStatus = computed(() => run.value?.status || diagnostics.value?.status)
const loading = ref(false)
const tried = ref(false)
const recallUnavailable = ref(false)

const runStatusLabels = new Map([
  ['running', '处理中'], ['completed', '已完成'], ['failed', '处理失败'],
  ['cancel_requested', '正在取消'], ['cancelled', '已取消'], ['abandoned', '运行中断'],
])
const outcomeLabels = new Map([
  ['answer', '对话回复'], ['clarification', '等待补充信息'], ['partial_answer', '已生成部分回复'],
  ['fallback', '已降级回复'], ['insufficient_material', '可用材料不足'],
  ['action_prepared', '操作卡已准备，等待确认'], ['action_success', '操作已完成'],
  ['action_failed', '操作准备或执行失败'], ['action_unknown', '操作结果待核对'],
])

const problemLabels = new Map([
  ['detail', '查询具体细节'], ['overview', '回顾概览'], ['personal', '个人说明'],
  ['business', '业务查询'], ['diary', '日记查询'],
])
const coverageLabels = new Map([
  ['full', '打开的日记已读完可用正文'], ['partial', '只读取了部分可用正文'],
  ['empty', '没有匹配的可用内容'], ['failed', '读取失败'], ['ambiguous', '有多个可能的出处'],
])
const readLabels = new Map([
  ['full', '本篇已读完'], ['partial', '本篇还有后续片段'], ['empty', '未读到片段'], ['failed', '读取失败'],
])
const stopLabels = new Map([
  ['done', '正常结束'], ['cancelled', '已取消'], ['total_deadline', '本轮超时'], ['loop_budget', '检索超时'],
  ['duplicate_call', '停止重复查询'], ['planner_error', '查询规划失败'], ['max_rounds', '达到查询轮数上限'],
  ['read_error', '读取失败'], ['no_material', '可用材料不足'], ['empty_result', '没有匹配结果'],
  ['clarify', '需要确认具体出处'], ['clarification', '需要确认具体出处'],
  ['output_error', '回答生成失败'],
])

function formatRange({ date_from: from, date_to: to }) {
  if (from && to) return from === to ? from : `${from} 至 ${to}`
  if (from) return `${from} 起`
  if (to) return `截至 ${to}`
  return '未指定日期'
}

async function load(event) {
  if (!event.currentTarget.open || loading.value) return
  loading.value = true
  tried.value = true
  diagnostics.value = null
  run.value = null
  recallUnavailable.value = false
  try {
    diagnostics.value = (await getDiaryRecallDiagnostics(props.runId))?.data ?? null
  } catch {
    recallUnavailable.value = true
  }
  if (!trace.value) {
    try {
      run.value = (await getRun(props.runId))?.data ?? null
    } catch {
      // If the recall endpoint responded, its observed run status is still useful.
    }
  }
  loading.value = false
}
</script>

<template>
  <details class="chat-diary-diagnostics" @toggle="load">
    <summary>回忆诊断</summary>
    <p v-if="loading" role="status">正在查询</p>
    <template v-else-if="tried">
      <p v-if="!diagnostics && !run" role="alert">这一轮的诊断暂时无法读取。</p>
      <dl class="diag-grid">
        <dt>运行编号</dt><dd class="diag-uuid" :title="runId">{{ runId }}</dd>
        <template v-if="runStatus">
          <dt>运行状态</dt><dd>{{ runStatusLabels.get(runStatus) || runStatus }}</dd>
        </template>
        <template v-if="run?.outcome">
          <dt>处理结果</dt><dd>{{ outcomeLabels.get(run.outcome) || run.outcome }}</dd>
        </template>
        <template v-if="run?.stop_reason && run.stop_reason !== run.outcome">
          <dt>结束原因</dt><dd>{{ stopLabels.get(run.stop_reason) || run.stop_reason }}</dd>
        </template>
        <template v-if="run?.error_code">
          <dt>错误代码</dt><dd>{{ run.error_code }}</dd>
        </template>
        <template v-if="trace">
          <dt>问题类型与查询日期</dt><dd>{{ problemLabels.get(trace.problem_type) || '未识别类型' }} · {{ formatRange(trace) }}</dd>
          <dt>候选日记编号</dt><dd>{{ trace.candidate_record_ids?.join('、') || '无' }}</dd>
          <dt>正文读取</dt>
          <dd v-if="!trace.reads?.length">未打开正文</dd>
          <dd v-for="(read, index) in trace.reads" :key="index">
            日记 #{{ read.record_id }} · {{ read.offset == null ? '起始位置未知' : `从第 ${read.offset + 1} 段开始` }} · {{ readLabels.get(read.status) || '读取状态未记录' }}
            <span v-if="read.chunk_ids?.length">（片段编号 {{ read.chunk_ids.join('、') }}）</span>
          </dd>
          <dt>正文覆盖与结束原因</dt><dd>{{ coverageLabels.get(trace.coverage) || '覆盖情况未记录' }} · {{ stopLabels.get(trace.stop_reason) || '结束原因未记录' }}</dd>
          <dt>引用的日记编号</dt><dd>{{ trace.cited_record_ids?.join('、') || '无' }}</dd>
        </template>
      </dl>
      <p v-if="!trace && (diagnostics || run)">{{ recallUnavailable ? '日记检索轨迹暂时无法读取。' : '这一轮没有保存日记检索轨迹。' }}</p>
    </template>
  </details>
</template>

<style scoped>
.chat-diary-diagnostics { margin-top: .55rem; padding-top: .45rem; border-top: 1px dashed #6c8aaf44; overflow-wrap: anywhere; font-size: .78rem; color: #365173; }
summary { display: inline-flex; align-items: center; gap: 5px; padding: 2px 9px; background: #e3edf9; border: 1px solid #96b3d8; color: #1d4375; font-size: 11px; font-weight: 700; cursor: pointer; list-style: none; }
summary::before { content: '▸'; font-size: 10px; color: #124bd8; transition: transform .15s; }
.chat-diary-diagnostics[open] summary::before { transform: rotate(90deg); }
summary::-webkit-details-marker { display: none; }
.diag-grid { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 3px 12px; margin: .5rem 0 0; padding: 8px 10px; background: #ebf3fc; border-left: 3px solid #124bd8; }
dt { font-weight: 700; color: #24416d; white-space: nowrap; }
dd { margin: 0; color: #3a567b; }
.diag-uuid { font-family: var(--font-mono); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
