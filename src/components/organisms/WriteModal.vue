<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useOverlayMotion } from '@/motion/useOverlayMotion'
import { useRouter } from 'vue-router'
import { useDialogFocus } from '@/composables/useDialogFocus'
import { useAuthStore } from '@/stores/auth'
import { IS_DEMO_PREVIEW } from '@/preview/mode'
import { DIARY_MAX_LENGTH, diaryDraftSession } from '@/utils/diaryDraft'
import { useRecordsStore } from '@/stores/records'
import { useSettingsStore } from '@/stores/settings'
import { useToastStore } from '@/stores/toast'
import { useActionsStore } from '@/stores/actions'
import { useGrowthStore } from '@/stores/growth'
import { useUIStore } from '@/stores/ui'
import { createPrepareKey } from '@/api/actions'
import { deleteVaultItem, getVaultItem } from '@/api/vault'
import { diaryImageIssue, withoutDiaryImages } from '@/utils/diaryMarkdown'
import DiaryEditor from '@/components/molecules/DiaryEditor.vue'

const props = defineProps({
  show: Boolean,
})
const emit = defineEmits(['close', 'saved'])

const router = useRouter()
const recordsStore = useRecordsStore()
const auth = useAuthStore()
const settingsStore = useSettingsStore()
const toast = useToastStore()
const actionsStore = useActionsStore()
const growthStore = useGrowthStore()
const ui = useUIStore()

const content = ref('')
const saveMode = ref('ONLY_SAVE')
const preparedAction = ref(null)
const draftStatus = ref('saved')
const modelBlocked = ref(false)
const restored = ref(false)
const owner = computed(() => auth.user?.id || null)
let draftSession = null
let memoryDraft = null
let prepareGeneration = 0
let pendingPrepareKey = null
let pendingPrepareFingerprint = ''
let restoring = false
const loading = ref(false)
const error = ref('')
const textareaEl = ref(null)
const imagesBusy = ref(false)
const dialogEl = ref(null)
const focusOpen = ref(false)
const openedAt = ref(new Date())
const prompts = ['今天发生了什么？', '有什么小事，让你觉得今天值得？', '现在的你，是什么心情？', '有哪件事，比昨天更进一步？']
const activePrompt = ref(0)
const pageTurn = ref(0)
const dateLabel = computed(() => new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(openedAt.value))
const dateNumber = computed(() => String(openedAt.value.getDate()).padStart(2, '0'))
const monthLabel = computed(() => new Intl.DateTimeFormat('en', { month: 'short' }).format(openedAt.value).toUpperCase())
const dialogFocus = useDialogFocus(() => focusOpen.value, dialogEl, 'textarea', onClose)
let pendingNavigation = null
function afterModalLeave() {
  if (props.show) return
  focusOpen.value = false
  const destination = pendingNavigation
  pendingNavigation = null
  if (destination) router.push(destination)
}
function choosePrompt(index) { activePrompt.value = index; pageTurn.value += 1; textareaEl.value?.focus({ preventScroll: true }) }

const MAX = DIARY_MAX_LENGTH

const count = computed(() => content.value.length)
const enabled = computed(() => content.value.trim().length > 0 && !loading.value && !imagesBusy.value && !preparedAction.value && !diaryImageIssue(content.value))

async function changeDraftImages(_content, { removed }) {
  for (const id of [].concat(removed || [])) {
    try {
      const { data } = await getVaultItem(id)
      const name = data?.original_name ?? data?.originalName
      if (!name) throw new Error('暂时无法核对图片，请重试')
      await deleteVaultItem(id, { confirmName: name.slice(-4) })
    } catch (error) {
      if (error.code !== 404) throw error
    }
  }
}

function fingerprint() {
  return JSON.stringify([saveMode.value, content.value.trim()])
}

function persistDraft(replace = false) {
  memoryDraft = { text: content.value, mode: saveMode.value, prepareKey: pendingPrepareKey }
  draftStatus.value = draftSession?.commit(memoryDraft, replace) ?? 'unavailable'
  return draftStatus.value === 'saved'
}

watch([content, saveMode], () => {
  if (!props.show || restoring) return
  if (pendingPrepareKey && pendingPrepareFingerprint !== fingerprint()) pendingPrepareKey = null
  if (saveMode.value !== 'AI_ASSISTED') modelBlocked.value = false
  persistDraft()
}, { flush: 'sync' })

watch([() => props.show, owner], ([open, user], previous) => {
  const accountChanged = previous?.length && previous[1] !== user
  if (accountChanged) {
    prepareGeneration++
    memoryDraft = null
    draftSession = null
    pendingPrepareKey = null
    pendingNavigation = null
    preparedAction.value = null
    loading.value = false
    restoring = true
    content.value = ''
    restoring = false
    if (open) emit('close')
    return
  }
  if (!open) return

  prepareGeneration++
  const previousStatus = draftStatus.value
  draftSession = diaryDraftSession(user)
  const stored = draftSession.load()
  const local = previousStatus === 'saved' ? stored.draft : memoryDraft ?? stored.draft
  draftStatus.value = local === stored.draft ? stored.status : previousStatus
  restoring = true
  pendingNavigation = null
  focusOpen.value = true
  openedAt.value = new Date()
  activePrompt.value = 0
  content.value = local?.text || ''
  saveMode.value = local?.mode || settingsStore.settings.default_record_mode || 'ONLY_SAVE'
  pendingPrepareKey = local?.prepareKey || null
  pendingPrepareFingerprint = fingerprint()
  preparedAction.value = null
  modelBlocked.value = false
  restored.value = Boolean(local?.text.trim())
  error.value = ''
  restoring = false
}, { immediate: true })

function goToModelSettings() {
  if (!persistDraft()) {
    toast.warning('草稿还没备份到此设备。请先解决草稿提示，或直接仅保存。')
    return
  }
  pendingNavigation = { name: 'models', query: { from: 'diary' } }
  emit('close')
}

function useThisDraft() {
  if (!window.confirm('将此页面的文字保留为此账号的设备草稿，覆盖另一页的草稿？')) return
  persistDraft(true)
}

function discardDraft() {
  if (loading.value || !window.confirm('放弃这段未提交的文字吗？')) return
  const status = draftSession?.commit(null)
  if (status === 'unavailable') {
    toast.warning('已放弃这页的文字。浏览器暂时无法清除设备里的旧草稿。')
  }
  // Closing a conflicting draft must leave the other tab’s draft intact.
  memoryDraft = null
  draftStatus.value = 'saved'
  pendingPrepareKey = null
  emit('close')
}

function clearAfterSubmit(session, generation) {
  const status = session?.commit(null)
  if (generation !== prepareGeneration) return
  pendingPrepareKey = null
  memoryDraft = null
  draftStatus.value = status ?? 'unavailable'
  if (status === 'unavailable') {
    toast.warning('已提交。设备里的旧草稿暂未清除，可以稍后放弃它。')
  }
}

async function handleSubmit() {
  if (!enabled.value) return

  const mode = saveMode.value
  const raw = content.value.trim()
  if (mode === 'AI_ASSISTED' && !withoutDiaryImages(raw).trim()) {
    error.value = '图片可以仅保存。写下几句文字后，就可以交给 AI 整理。'
    return
  }
  if (mode === 'AI_ASSISTED' && !settingsStore.isModelConfigComplete) {
    modelBlocked.value = true
    toast.warning('请先配置对话模型，或选择仅保存原文。')
    return
  }
  if (mode === 'AI_ASSISTED' && !(await growthStore.ensureConfigured())) {
    persistDraft()
    ui.requestGrowthSetup('write')
    router.push({ name: 'mirror', query: { setup: 'growth' } })
    return
  }

  const generation = ++prepareGeneration
  const session = draftSession
  const submittingOwner = owner.value
  const currentAccount = () => owner.value === submittingOwner && Boolean(submittingOwner)
  const currentEditor = () => currentAccount() && generation === prepareGeneration && props.show
  if (!pendingPrepareKey || pendingPrepareFingerprint !== fingerprint()) {
    pendingPrepareKey = createPrepareKey()
    pendingPrepareFingerprint = fingerprint()
  }
  persistDraft()
  loading.value = true
  error.value = ''
  modelBlocked.value = false
  try {
    if (IS_DEMO_PREVIEW && mode === 'ONLY_SAVE') {
      const record = await recordsStore.createRecord(raw, false)
      clearAfterSubmit(session, generation)
      if (currentEditor()) {
        emit('saved', record)
        emit('close')
        toast.success('已保存为仅记录')
      }
      return
    }

    const action = await actionsStore.prepare('record.create', { rawContent: raw, mode }, pendingPrepareKey)
    if (!currentAccount()) return
    if (!action?.id) throw new Error('missing action')
    if (action.state === 'CANCELLED') {
      if (currentEditor()) {
        pendingPrepareKey = null
        persistDraft()
        error.value = '上一次候选已放弃。这段原文仍在，请重新提交。'
        toast.warning(error.value)
      }
      return
    }

    if (mode === 'AI_ASSISTED') {
      clearAfterSubmit(session, generation)
      if (!currentEditor()) return
      preparedAction.value = action
      pendingNavigation = { name: 'records' }
      const savedId = action.state === 'SUCCEEDED' ? action.result?.recordId : null
      if (savedId != null) emit('saved', { id: savedId })
      emit('close')
      if (savedId != null) toast.success('记录已保存')
      else toast.info('已交给 AI 整理，进度会显示在记录列表')
      return action
    }

    const result = action.state === 'SUCCEEDED' ? action : await actionsStore.submitRecord(action.id, { isCurrent: currentAccount })
    if (!currentAccount()) return
    if (result?.state !== 'SUCCEEDED' || result.result?.recordId == null) {
      if (currentEditor()) {
        error.value = '暂时无法确认保存结果。原文仍在，可以再次点击仅保存来核对同一次提交。'
        toast.show(error.value, 'error', 5500)
      }
      return
    }
    clearAfterSubmit(session, generation)
    if (currentEditor()) {
      emit('saved', { id: result.result.recordId })
      emit('close')
      toast.success('已保存为仅记录')
    }
    return result
  } catch {
    if (!currentEditor()) return
    error.value = '暂时无法提交，原文仍在这里。请检查连接后重试。'
    toast.show(error.value, 'error', 5500)
  } finally {
    if (generation === prepareGeneration) loading.value = false
  }
}

function onClose() {
  if (loading.value || imagesBusy.value) return
  if (content.value.trim() && draftStatus.value === 'conflict' &&
      !window.confirm('另一页已更新设备草稿。这页的文字尚未备份，仍要关闭吗？')) return
  if (content.value.trim() && draftStatus.value === 'unavailable') {
    toast.warning('草稿暂时只保留在当前页面，刷新前请复制原文或保存。')
  }
  emit('close')
}

function beforeUnload(event) {
  if (memoryDraft?.text.trim() && draftStatus.value !== 'saved') {
    event.preventDefault()
    event.returnValue = ''
  }
}

// ---- 桌面/移动形态切换（2a）：≥900px 居中 modal，<900px 底部抽屉 ----
/** 窗口 ≥900px（与全局断点一致）；用 matchMedia 而非 resize 轮询 */
const desktopMq = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(min-width: 900px)')
  : null
const isDesktop = ref(desktopMq ? desktopMq.matches : false)
const overlay = useOverlayMotion(() => ({ xPercent: -50, yPercent: isDesktop.value ? -50 : 0, distance: 100, rotation: isDesktop.value ? -7 : -3, scale: .86, enterDuration: 720, leaveDuration: 340, ease: 'back.out(1.15)' }))

function onMqChange(e) {
  isDesktop.value = e.matches
}

onMounted(() => {
  desktopMq?.addEventListener?.('change', onMqChange)
  window.addEventListener('beforeunload', beforeUnload)
})

onBeforeUnmount(() => {
  desktopMq?.removeEventListener?.('change', onMqChange)
  window.removeEventListener('beforeunload', beforeUnload)
})
</script>

<template>
  <Teleport to="body">
    <Transition :css="false" v-bind="overlay.backdropHooks"><div v-if="show" class="modal-overlay" @click="onClose" /></Transition>
    <Transition :css="false" v-bind="overlay.panelHooks" @after-enter="dialogFocus.focusInitial" @after-leave="afterModalLeave">
      <section v-if="show" ref="dialogEl" :class="['write-modal', { desktop: isDesktop }]" role="dialog" aria-modal="true" aria-labelledby="write-title" tabindex="-1" @keydown.ctrl.enter.prevent="handleSubmit" @keydown.meta.enter.prevent="handleSubmit">
        <aside class="write-stage">
          <span class="write-stage-word" aria-hidden="true">DEAR<br>MYSELF.</span>
          <span class="notebook-edition" aria-hidden="true">VOL. {{ openedAt.getFullYear() }} / MY DAYS</span>
          <div class="write-date"><b>{{ dateNumber }}</b><span>{{ monthLabel }}<small>{{ openedAt.getFullYear() }}</small></span></div>
          <div class="write-stage-copy"><span class="write-kicker">留给未来的自己</span><h2 id="write-title">这一刻，<br>值得留下。</h2><p>不必写得完整，也不用想好答案。<br>从今天的一件小事开始。</p></div>
          <div class="notebook-photo" aria-hidden="true"><div /><span>somewhere in my blue hour.</span><i>✦</i></div>
          <span class="notebook-sticker" aria-hidden="true">KEEP<br>THIS DAY ↗</span>
          <svg class="notebook-doodle" viewBox="0 0 240 80" aria-hidden="true"><path d="M8 45 Q45 0 80 38 T145 35 Q170 15 194 32 M181 17l17 17-24 6 M210 5l5 16 17 3-14 10 1 18-12-13-17 5 9-15-9-13 17 2Z" /></svg>
          <span class="write-stage-bottom">MIRROR / 一天一页，慢慢成为自己。</span>
        </aside>
        <div class="notebook-binding" aria-hidden="true"><i v-for="n in 8" :key="n" /></div>
        <div class="write-paper" :class="{ 'has-action': !!preparedAction }">
          <span class="notebook-bookmark" aria-hidden="true">TODAY</span>
          <header class="write-header"><div><span>写日记</span><time :datetime="openedAt.toLocaleDateString('sv-SE')">{{ dateLabel }}</time></div><button class="write-cancel" :disabled="loading || imagesBusy" @click="onClose" aria-label="关闭写日记">关闭 <span aria-hidden="true">×</span></button></header>
          <div class="write-body">
            <span v-if="pageTurn" :key="pageTurn" class="notebook-page-flip" aria-hidden="true" />
            <p class="write-address" aria-hidden="true">Dear myself,<span>把今天写成自己的故事。</span></p>
            <div v-if="error" class="write-error" role="alert">{{ error }}</div>
            <div v-if="modelBlocked" class="write-draft-note" role="status">
              <span>还没有可用的对话模型。原文仍在草稿里。</span>
              <button type="button" @click="saveMode = 'ONLY_SAVE'">改为仅保存</button>
              <button type="button" @click="goToModelSettings">去配置模型</button>
            </div>
            <DiaryEditor :key="owner" ref="textareaEl" v-model="content" textarea-class="write-textarea" :placeholder="prompts[activePrompt]" :max-length="MAX" :disabled="loading || !!preparedAction" described-by="write-hint" :persist-images="changeDraftImages" @busy="imagesBusy = $event" />
            <div v-if="content.trim()" class="write-draft-note" aria-live="polite">
              <span v-if="draftStatus === 'conflict'">另一页的草稿有更新。这页的文字仍可编辑。</span>
              <span v-else-if="draftStatus === 'unavailable'">无法备份到此设备。文字暂存在当前页面。</span>
              <span v-else>{{ restored ? '已恢复此设备草稿' : '草稿已保留在此设备' }}</span>
              <button v-if="draftStatus === 'conflict'" type="button" :disabled="loading" @click="useThisDraft">保留此页草稿</button>
              <button type="button" :disabled="loading || imagesBusy" @click="discardDraft">放弃草稿</button>
            </div>
            <div class="write-prompts" aria-label="书写灵感"><span>从这里开始</span><button v-for="(label, index) in ['一件小事', '此刻心情', '一点进展']" :key="label" :aria-pressed="activePrompt === index + 1" @click="choosePrompt(index + 1)">{{ label }} <i aria-hidden="true">↗</i></button></div>
          </div>
          <footer class="write-footer">
            <div class="write-permission" role="radiogroup" aria-label="保存方式">
              <label :class="['permission-option', { selected: saveMode === 'ONLY_SAVE' }]">
                <input v-model="saveMode" type="radio" value="ONLY_SAVE" :disabled="loading || !!preparedAction">
                <span><b>仅保存</b><small>这次不调用 AI 整理；以后可单独请求整理</small></span>
              </label>
              <label :class="['permission-option', { selected: saveMode === 'AI_ASSISTED' }]">
                <input v-model="saveMode" type="radio" value="AI_ASSISTED" :disabled="loading || !!preparedAction">
                <span><b>AI 帮我整理</b><small>先回列表，AI 在后台整理；你确认后再保存</small></span>
              </label>
            </div>
            <div class="write-footer-main"><div><p id="write-hint" class="write-hint">{{ saveMode === 'ONLY_SAVE' ? '仅保存原文，不调用 AI 整理。' : '进度会留在列表里。整理完成后，打开修改并确认保存。' }}</p><span class="write-shortcut">Ctrl / ⌘ + Enter 保存</span></div><span class="write-counter" :class="{ full: count === MAX }" aria-live="off"><b>{{ count }}</b> / {{ MAX }}</span><button v-if="!preparedAction" :class="['write-submit', { enabled }]" :disabled="!enabled" @click="handleSubmit">{{ loading ? '准备中…' : saveMode === 'ONLY_SAVE' ? '仅保存' : '交给 AI，返回列表' }} <span aria-hidden="true">↗</span></button><button v-else class="write-submit" :disabled="loading" @click="onClose">{{ preparedAction.state === 'PENDING' ? '关闭' : '完成' }}</button></div>
          </footer>
        </div>
      </section>
    </Transition>
  </Teleport>
</template>

<style scoped src="@/assets/styles/notebook.css"></style>
