<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { isNavigationFailure, NavigationFailureType, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useSettingsStore } from '@/stores/settings'
import { useChatStore } from '@/stores/chat'
import { useRecordsStore } from '@/stores/records'
import { useAiUsageStore } from '@/stores/aiUsage'
import { PETS, resolvePet } from '@/utils/petCatalog'
import { clampPetPosition, PET_ROUTES, sceneLabel, usageCaption } from '@/utils/aiUsage'
import { usePetPlay } from '@/composables/usePetPlay'
import { usePetMood } from '@/composables/usePetMood'
import { createPetTapSequence, petChargeTier } from '@/utils/petPlay'
import { petTip } from '@/utils/petPersonality'
import { PET_FOOTPRINTS } from '@/utils/petFootprints'
import { IS_DEMO_PREVIEW } from '@/preview/mode'
import PetSprite from './PetSprite.vue'
import PetUsagePanel from './PetUsagePanel.vue'
import PetAppearance from './PetAppearance.vue'
import PetImpact from './PetImpact.vue'
import './pet.css'

const usage = useAiUsageStore(), auth = useAuthStore(), settings = useSettingsStore(), router = useRouter()
const chat = useChatStore(), records = useRecordsStore()
const state = usage.data
const viewport = ref({width:window.innerWidth,height:window.innerHeight})
const position = ref({x:window.innerWidth - 175,y:window.innerHeight - 215})
const blocked = ref(false), hidden = ref(document.hidden), touched = ref(0), interaction = ref(''), idleExpression = ref('idle'), bubble = ref(null), bubbleHover = ref(false), localSpeech = ref('')
const active = computed(() => state.recent.filter(task => task.status === 'running'))
const focusedTask = computed(() => active.value.find(task => ['chat','planning','record_analysis'].includes(task.scene)) || active.value[0] || state.recent[0] || {model:settings.settings.ai_model,provider:settings.settings.ai_provider})
const flightCharacter = ref(null)
const character = computed(() => flightCharacter.value || resolvePet(focusedTask.value,state.preferences.character))
const pet = computed(() => PETS.find(item => item.id === character.value))
const offline = computed(() => hidden.value || state.preferences.hidden)
const paused = computed(() => offline.value || blocked.value || state.panelOpen || state.pickerOpen)
const expression = computed(() => play.phase === 'charging' ? ['annoyed','angry','overheated'][petChargeTier(play.charge)] : play.phase === 'flying' ? 'dizzy' : play.phase === 'caught' ? 'shy' : mood.phase !== 'idle' ? mood.expression : interaction.value || (active.value.length ? 'thinking' : bubble.value ? ['error','cancelled'].includes(bubble.value.status) ? 'sad' : 'success' : idleExpression.value))
const activityLabel = computed(() => state.pollError ? '用量暂未连接' : active.value.length ? `正在处理 ${active.value.length} 项` : state.preferences.character === 'auto' ? '跟随模型' : '固定搭档')
const placement = computed(() => {
  const panelWidth = state.pickerOpen ? 440 : 300
  const left = position.value.x >= panelWidth + 64 ? position.value.x - panelWidth - 48 : Math.min(viewport.value.width - panelWidth - 24, position.value.x + 174)
  if (!state.pickerOpen) {
    const bottom = Math.max(20,Math.min(viewport.value.height - position.value.y - 160,viewport.value.height - 430))
    return {left:`${Math.max(24,left)}px`,bottom:`${bottom}px`,maxHeight:`${viewport.value.height - bottom - 20}px`}
  }
  const top = Math.max(20,Math.min(position.value.y - 350,viewport.value.height - 430))
  return { left:`${Math.max(24,left)}px`, top:`${top}px`, maxHeight:`${viewport.value.height - top - 24}px` }
})
const taps = createPetTapSequence()
const mood = usePetMood({onSay:kind=>say(petTip(character.value,0,kind)),onSettled:()=>{flightCharacter.value=null}})
const play = usePetPlay({
  position, viewport, disabled:paused, owner:() => [auth.user?.id,auth.token], footprint:() => PET_FOOTPRINTS[character.value],
  persist:position => usage.setPreference({position}),
  onCharge() { mood.cancel(); flightCharacter.value = character.value; clearTimeout(bubbleTimer); clearTimeout(interactionTimer); bubble.value = null; localSpeech.value = ''; interaction.value = 'pout'; taps.reset() },
  onProtest:tier=>say(petTip(character.value,tier,'protests')),
  onCatch() { mood.cancel(); bubble.value=null; say(petTip(character.value,0,'caught')); react('shy') },
  onDrop() { idleAt=Date.now();mood.placed() },
  onLand() { idleAt = Date.now(); mood.land(play.releaseHeat,character.value) },
  onCancel() { mood.cancel(); interaction.value = ''; flightCharacter.value = null; clearTimeout(speechTimer); localSpeech.value='' },
})
let idleAt = Date.now(), interactionTimer, speechTimer, bubbleTimer, blinkTimer, pollingTimer, activityTimer, observer, resumeSeed = true, alive = true
function resetPosition() {
  position.value = clampPetPosition(state.preferences.position || {x:viewport.value.width - 175,y:viewport.value.height - 215},viewport.value)
}
watch(() => auth.user?.id, () => { resetPosition(); clearTimeout(bubbleTimer); bubble.value = null; bubbleHover.value = false; localSpeech.value = ''; resumeSeed = true; taps.reset() }, {immediate:true,flush:'sync'})
watch(() => router.currentRoute.value.fullPath, () => { state.panelOpen = false })
function resize() { play.cancel(); viewport.value = {width:window.innerWidth,height:window.innerHeight}; position.value = clampPetPosition(position.value,viewport.value) }
function checkModal() { blocked.value = !!document.querySelector('[role="dialog"][aria-modal="true"]:not([data-usage-dialog]), dialog[open]') }
function visibility() { hidden.value = document.hidden }
async function poll() {
  if (paused.value || IS_DEMO_PREVIEW || !alive) return
  const seed = resumeSeed
  resumeSeed = false
  const claim = callback => navigator.locks?.request ? navigator.locks.request(`mirror-pet-${auth.user?.id}`, callback) : callback()
  await usage.poll({seed,claim})
}
watch(offline, next => {
  if (!next) return
  resumeSeed = true; usage.suspend(); bubble.value = null; localSpeech.value = ''
}, {flush:'sync'})
watch(paused, next => {
  clearTimeout(bubbleTimer); bubbleHover.value = false
  if (!next) {
    if (bubble.value) bubbleTimer = setTimeout(nextBubble,6000)
    else nextBubble()
    poll()
  }
})
watch(() => chat.sending, (sending, wasSending) => { if (wasSending && !sending) poll() })
watch(() => records.processingRecords.length, (count, previous) => { if (count < previous) poll() })
function nextBubble() {
  clearTimeout(bubbleTimer)
  if (paused.value || play.busy || mood.phase!=='idle' || bubbleHover.value) return
  showNextBubble()
}
function showNextBubble() {
  bubble.value = state.notifications.shift() || null
  if (bubble.value) { idleAt = Date.now(); if (!bubbleHover.value) bubbleTimer = setTimeout(nextBubble,6000) }
}
function dismissBubble() {
  clearTimeout(bubbleTimer)
  bubble.value = null
  if (!paused.value) showNextBubble()
}
watch(() => state.notifications.length, () => { if (!bubble.value) nextBubble() })
function hoverBubble(value) { bubbleHover.value = value; clearTimeout(bubbleTimer); if (!value && bubble.value) bubbleTimer = setTimeout(nextBubble,6000) }
function showUsage() { bubble.value = null; state.pickerOpen = false; if (state.panelOpen) state.panelOpen = false; else usage.openPanel() }
async function showBubbleDetail() {
  const id = bubble.value?.id
  if (!id) return
  const failure = await router.push({name:'aiUsage',query:{task:id}})
  if (!isNavigationFailure(failure,NavigationFailureType.aborted | NavigationFailureType.cancelled)) { clearTimeout(bubbleTimer); bubble.value = null }
}
function showAppearance() { state.panelOpen = false; state.pickerOpen = true }
function minimize() { state.panelOpen = false; state.pickerOpen = false; usage.setPreference({hidden:true}) }
function routeTo(name) { router.push(PET_ROUTES[name]) }
function say(text) {
  localSpeech.value = text
  clearTimeout(speechTimer)
  speechTimer = setTimeout(() => { localSpeech.value = ''; if (!bubble.value) nextBubble() },4000)
}
function react(value, duration = 950) {
  interaction.value = value; clearTimeout(interactionTimer)
  interactionTimer = setTimeout(() => { interaction.value = '' },duration)
}
function interact() {
  if (!play.tap()) return
  idleAt = Date.now(); touched.value++
  if(mood.soothe()) {react('shy');taps.reset();return}
  const step = taps.tap(idleAt)
  react(['shy','pout','success','blink'][step.recent ? 0 : step.index % 4])
  clearTimeout(bubbleTimer); clearTimeout(speechTimer); localSpeech.value = ''; bubbleHover.value = false
  if (step.recent && state.recent.length) {
    bubble.value = {...state.recent[0],recalled:true}
    bubbleTimer = setTimeout(nextBubble,6000)
  } else {
    bubble.value = null
    say(petTip(character.value,step.index,step.recent ? 'empty':'tips'))
  }
}
watch(() => play.busy, busy => {
  clearTimeout(bubbleTimer)
  if (!busy && bubble.value) bubbleTimer = setTimeout(nextBubble,6000)
  else if (!busy && !localSpeech.value) nextBubble()
})
function keyboardMove(event) {
  const delta = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key]
  if (!delta) return
  play.cancel()
  event.preventDefault()
  const step = event.shiftKey ? 30 : 10
  position.value = clampPetPosition({x:position.value.x + delta[0]*step,y:position.value.y + delta[1]*step},viewport.value)
  usage.setPreference({position:position.value}); idleAt = Date.now()
}
onMounted(() => {
  checkModal(); poll()
  pollingTimer = setInterval(poll,8000)
  activityTimer = setInterval(() => {
    if (paused.value || play.busy || mood.phase!=='idle' || active.value.length) return
    idleExpression.value = Date.now() - idleAt > 45000 ? 'sleep':'blink'
    clearTimeout(blinkTimer)
    if (idleExpression.value === 'blink') blinkTimer = setTimeout(() => { idleExpression.value = 'idle' },180)
  },5000)
  observer = new MutationObserver(checkModal)
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','aria-modal']})
  document.addEventListener('visibilitychange',visibility)
  window.addEventListener('resize',resize)
})
onBeforeUnmount(() => {
  alive = false; usage.suspend(); state.panelOpen = false; state.pickerOpen = false
  for (const timer of [interactionTimer,speechTimer,bubbleTimer,blinkTimer,pollingTimer,activityTimer]) { clearTimeout(timer); clearInterval(timer) }
  observer?.disconnect(); document.removeEventListener('visibilitychange',visibility); window.removeEventListener('resize',resize)
})
</script>
<template>
  <div v-if="!state.preferences.hidden && !blocked" class="desktop-pet" :class="{'pet-dragging':play.phase === 'dragging','pet-charging':play.phase === 'charging','pet-flying':play.phase === 'flying','pet-caught':play.phase==='caught','pet-waking':mood.phase==='waking','pet-sulking':mood.phase==='sulking','pet-left-edge':position.x < 340,'pet-top-edge':position.y < 250}" :style="{left:`${position.x}px`,top:`${position.y}px`}" :data-character="character" :data-expression="expression" :data-play-phase="play.phase" :data-recovery="mood.phase" :data-charge="play.charge.toFixed(2)" :data-impacts="play.impacts">
    <div v-if="!paused && ((!play.busy && (bubble || localSpeech)) || (play.phase==='charging' && localSpeech))" class="pet-bubble" :class="{'pet-play-bubble':play.phase==='charging'}" @mouseenter="hoverBubble(true)" @mouseleave="hoverBubble(false)" @focusin="hoverBubble(true)" @focusout="hoverBubble(false)">
      <button v-if="bubble" class="pet-bubble-content" @click="showBubbleDetail"><b>{{ bubble.recalled ? '最近一次 · ' : '' }}{{ bubble.label || sceneLabel(bubble.scene) }}{{ bubble.status === 'error' ? '未完成' : bubble.status === 'cancelled' ? '已取消' : bubble.status === 'running' ? '处理中' : '用量已记录' }}</b><span>{{ usageCaption(bubble) }}</span><small>查看本次明细</small></button><p v-else>{{ localSpeech }}</p>
      <button v-if="bubble" class="pet-bubble-dismiss" aria-label="关闭用量提示" @click="dismissBubble">×</button>
    </div>
    <span v-if="!paused && !play.busy && bubble && !bubble.recalled" :key="`receipt-${bubble.id}`" class="pet-receipt" aria-hidden="true"><svg viewBox="0 0 24 30"><path d="M3 1h18v27l-3-2-3 2-3-2-3 2-3-2-3 2Z" fill="#fff7dc" stroke="#446c9a"/><path d="M7 8h10M7 13h10M7 18h6" stroke="#6997b5" stroke-width="1.5"/></svg></span>
    <PetImpact v-if="play.impactCue && play.phase==='flying'" :key="play.impactCue.id" :cue="play.impactCue" />
    <div class="pet-toolbar" role="group" aria-label="桌宠操作">
      <button aria-label="用量" title="用量" @click="showUsage"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16V10m6 6V4m6 12V7" /></svg></button>
      <button aria-label="换角色" title="换角色" @click="showAppearance"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M15.8 10.5a6.5 6.5 0 1 1-6.3-6.3M14 2v5m-2.5-2.5h5M6.5 11c1.5 2 4 2 5.5 0" /><circle cx="6.8" cy="8" r=".65" class="pet-icon-dot" /><circle cx="11.2" cy="8" r=".65" class="pet-icon-dot" /></svg></button>
      <button aria-label="账本" title="账本" @click="routeTo('ledger')"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3h11v14H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm0 0v14m3-9h5m-5 4h3" /></svg></button>
      <button aria-label="模型设置" title="模型设置" @click="routeTo('models')"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 6h3m4 0h7M3 14h7m4 0h3" /><circle cx="8" cy="6" r="2" /><circle cx="12" cy="14" r="2" /></svg></button>
      <button aria-label="收起" title="收起" @click="minimize"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7 5 5 5-5M5 16h10" /></svg></button>
    </div>
    <button class="pet-body" :aria-label="`与 ${pet.name} 互动；点击回看用量，连点有小提示，按住蓄力、松手弹射；拖动或方向键调整位置`" @pointerdown="play.pointerDown" @pointermove="play.pointerMove" @pointerup="play.pointerEnd" @pointercancel="play.pointerEnd" @lostpointercapture="play.phase === 'charging' || play.phase === 'pressing' ? play.cancel() : null" @contextmenu.prevent @click="interact" @keydown="keyboardMove"><span class="pet-play-shape" :style="play.shapeStyle"><span :key="touched" class="pet-character" :class="{'pet-touched':touched > 0}"><PetSprite :character="character" :expression="expression" /></span></span></button>
    <span class="pet-ground" aria-hidden="true" /><span class="pet-name">{{ pet.name }}<i :class="{'is-active':active.length}" /></span><span class="pet-activity" :title="state.pollError || activityLabel">{{ activityLabel }}</span>
  </div>
  <PetUsagePanel v-if="state.panelOpen && !blocked" :placement="placement" />
  <PetAppearance v-if="state.pickerOpen && !blocked" :placement="placement" />
</template>
