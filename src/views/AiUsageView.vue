<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useAiUsageStore } from '@/stores/aiUsage'
import PageMasthead from '@/components/molecules/PageMasthead.vue'
import AiUsageReport from '@/components/pet/AiUsageReport.vue'
import PetTaskDetail from '@/components/pet/PetTaskDetail.vue'
import '@/assets/styles/ai-usage.css'
const route = useRoute(), router = useRouter(), auth = useAuthStore(), usage = useAiUsageStore()
const content = ref(null)
let initialized = false
const taskId = computed(() => typeof route.query.task === 'string' && route.query.task.length <= 256 ? route.query.task : '')
watch([taskId,()=>auth.user?.id], ([id,owner]) => {
  usage.data.panelOpen = false
  usage.clearDetail()
  if (!owner || route.name !== 'aiUsage') return
  if (id) usage.openDetail(id)
  else if (!initialized || (!usage.data.summary && !usage.data.loading)) usage.loadPanel()
  initialized = true
  if (content.value) content.value.scrollTop = 0
}, {immediate:true})
function detail(id) { router.push({name:'aiUsage',query:{task:id}}) }
function overview() { router.push({name:'aiUsage'}) }
onBeforeUnmount(() => usage.clearDetail())
</script>
<template>
  <div class="page usage-page">
    <div ref="content" class="page-content usage-page-content">
      <div class="usage-page-inner">
        <PageMasthead title="AI 用量" english="USAGE" description="每一次调用，都有迹可循。">
          <RouterLink class="usage-model-link" :to="{name:'models'}">模型中心 <span aria-hidden="true">↗</span></RouterLink>
        </PageMasthead>
        <div class="usage-page-heading"><div><span>AI 用量</span><h2>{{ taskId ? '本次调用的明细。' : '每一份消耗，清清楚楚。' }}</h2></div><p>{{ taskId ? '保留每次请求的真实回执' : 'Token 与积分按接口分别记录' }}</p></div>
        <PetTaskDetail v-if="taskId" @back="overview" @retry="usage.openDetail(taskId)" />
        <AiUsageReport v-else @open-task="detail" />
      </div>
    </div>
  </div>
</template>
