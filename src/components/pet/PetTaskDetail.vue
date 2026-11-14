<script setup>
import { useAiUsageStore } from '@/stores/aiUsage'
import { formatCount, formatCredits, usageCaption, sceneLabel, STATUS_LABELS } from '@/utils/aiUsage'
const usage = useAiUsageStore()
const emit = defineEmits(['back','retry'])
const date = value => value ? new Date(value).toLocaleString('zh-CN', {timeZone:'Asia/Shanghai',hour12:false}) : '尚未结束'
</script>
<template>
  <section class="usage-detail">
    <button class="usage-back" @click="emit('back')">← 返回用量记录</button>
    <p v-if="usage.data.detailLoading" class="usage-message" role="status">正在读取请求明细…</p>
    <p v-else-if="usage.data.detailError" class="usage-message usage-error" role="alert">{{ usage.data.detailError }}<button @click="emit('retry')">重新读取</button></p>
    <template v-else-if="usage.data.detail">
      <header><span class="usage-status" :data-status="usage.data.detail.status">{{ STATUS_LABELS[usage.data.detail.status] || usage.data.detail.status }}</span><h3>{{ usage.data.detail.label || sceneLabel(usage.data.detail.scene) }}</h3><p>{{ usageCaption(usage.data.detail) }}</p></header>
      <dl class="usage-detail-facts"><div><dt>模型</dt><dd>{{ usage.data.detail.model || '未报告模型' }}</dd></div><div><dt>开始</dt><dd>{{ date(usage.data.detail.started_at) }}</dd></div><div><dt>结束</dt><dd>{{ date(usage.data.detail.completed_at) }}</dd></div><div><dt>已确认请求</dt><dd>{{ formatCount(usage.data.detail.request_count) }} 次</dd></div></dl>
      <p v-if="usage.data.detail.incomplete_count" class="usage-gap">{{ usage.data.detail.incomplete_count }} 个调用未完整返回统计。以下只列已经确认的请求，失败也可能产生用量。</p>
      <p v-if="!usage.data.detail.attempts?.length" class="usage-message">没有可展示的上游请求回执。</p>
      <ol v-else class="usage-attempts"><li v-for="(attempt, index) in usage.data.detail.attempts" :key="attempt.id"><header><b>请求 {{ index + 1 }}</b><span class="usage-status" :data-status="attempt.status">{{ STATUS_LABELS[attempt.status] || attempt.status }}</span><small>{{ attempt.usage_state === 'complete' ? '用量完整' : attempt.usage_state === 'partial' ? '用量部分已知' : '用量未知' }}</small></header><p class="usage-attempt-model">{{ attempt.model || '未报告模型' }}</p><dl><div><dt>输入</dt><dd>{{ formatCount(attempt.input_tokens) }}</dd></div><div><dt>输出</dt><dd>{{ formatCount(attempt.output_tokens) }}</dd></div><div><dt>总 Token</dt><dd>{{ formatCount(attempt.total_tokens) }}</dd></div></dl><p v-if="attempt.credits != null" class="usage-attempt-credit">{{ attempt.channel_name || '当前渠道' }}：{{ formatCredits(attempt.credits) }} {{ attempt.credit_unit || '积分' }}</p><footer><span v-if="attempt.latency_ms != null">{{ formatCount(attempt.latency_ms) }} ms</span><span v-if="attempt.http_status">HTTP {{ attempt.http_status }}</span><span v-if="!attempt.latency_ms && !attempt.http_status">未报告响应信息</span></footer></li></ol>
    </template>
  </section>
</template>
