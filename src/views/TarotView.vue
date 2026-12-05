<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import { useTarotStore } from '@/stores/tarot'
import { useAuthStore } from '@/stores/auth'
import { useUIStore } from '@/stores/ui'
import { tarotDate } from '@/utils/tarotProtocol'
import { tarotPerspective, orientationLabel, tarotImage } from '@/utils/tarotPresentation'
import TarotHistory from '@/components/tarot/TarotHistory.vue'
import TarotCard from '@/components/tarot/TarotCard.vue'
import TarotRitual from '@/components/tarot/TarotRitual.vue'
import TarotGalleryDialog from '@/components/tarot/TarotGalleryDialog.vue'
import TarotReferenceSettings from '@/components/tarot/TarotReferenceSettings.vue'
import TarotSourceDialog from '@/components/tarot/TarotSourceDialog.vue'
import MobileSummaryButton from '@/components/molecules/MobileSummaryButton.vue'
import MobileDesktopButton from '@/components/molecules/MobileDesktopButton.vue'
import { prefersLightweightTarotMotion } from '@/motion/tarotMotion'

const tarot = useTarotStore(), auth = useAuthStore(), ui = useUIStore()
const lightweight = prefersLightweightTarotMotion()
const tab = ref('daily'), gallery = ref(null), source = ref(null), ritual = ref(null)
const scrollArea = ref(null), questionForm = ref(null), readingPanel = ref(null)
const readingInView = ref(false)
const galleryOrientation = ref(null)
const dailyPerspective = computed(() => tarotPerspective(tarot.dailyCard, tarot.daily?.draw?.orientation))
const questionPerspective = computed(() => tarotPerspective(tarot.questionCard, tarot.reading?.orientation))
const collectionEntry = id => tarot.collection?.entries.find(entry => entry.card_id === id)
const collectionRoute = { name: 'gallery', query: { hall: 'tarot' } }
const tabs = [{ id: 'daily', name: '每日运势' }, { id: 'question', name: '问一问' }, { id: 'collection', name: '收藏册', to: collectionRoute }, { id: 'history', name: '相遇记录' }]
const todayDrawn = computed(() => tarot.daily?.draw?.draw_date === tarot.daily?.server_date)
const recoveredPerspective = computed(() => tarotPerspective(recoveredCard.value, tarot.recoveredDaily?.orientation))
const recoveredCard = computed(() => tarot.cards.find(c => c.id === tarot.recoveredDaily?.card_id))
const terminalMessage = computed(() => tarot.analysis?.status === 'stale' ? '参考资料已变更或撤回，旧解读已隐藏。可以用当前资料重新解读。' : tarot.analysis?.status === 'failed' ? '这次解读没有完成。牌已保留，可以重新解读。' : '')
function showCard(card, orientation = null) { if (!card) return; gallery.value = card; galleryOrientation.value = orientation }
function openRitual(mode) {
  if (tarot.busy || (mode === 'question' && tarot.analyzing)) return
  ritual.value = { mode, result: null, error: '' }
}
async function confirmRitual() {
  const current = ritual.value, user = auth.user?.id
  if (!current || tarot.busy) return
  current.error = ''
  const result = current.mode === 'daily' ? await tarot.drawDaily() : await tarot.drawQuestion()
  if (ritual.value !== current || auth.user?.id !== user) return
  if (!result) { current.error = tarot.error || '暂时无法抽取，请返回牌桌确认上次操作。'; return }
  const cardId = current.mode === 'daily' ? result.draw?.card_id : result.card_id
  const card = tarot.cards.find(item => item.id === cardId)
  if (!card) { current.error = '牌面暂未加载，请返回牌桌重新加载。'; return }
  current.result = { card, newlyCollected: current.mode === 'daily' && !!result.newly_collected, drawDate: result.draw?.draw_date, orientation: (current.mode === 'daily' ? result.draw : result).orientation || 'upright' }
}
function switchTab(id) { tab.value = id; tarot.error = ''; tarot.notice = ''; if (id === 'history') tarot.loadHistory() }
function updateReadingPosition() {
  const viewport = scrollArea.value
  const reading = readingPanel.value
  readingInView.value = !!(reading && viewport &&
    reading.getBoundingClientRect().top - viewport.getBoundingClientRect().top <= Math.min(360, viewport.clientHeight * .55))
}
watch(readingPanel, updateReadingPosition, { flush: 'post' })
useResizeObserver([scrollArea, questionForm], updateReadingPosition)

let timer, dailyTick = 0, mounted = true
async function refresh() {
  if (document.hidden) return
  try { await tarot.refreshDaily(); if (tarot.analysis) await tarot.poll() } catch (e) { tarot.error = `暂时无法刷新：${e.message}` }
}
watch(() => auth.user?.id, () => { gallery.value = source.value = ritual.value = null; tarot.load(); if (tab.value === 'history') tarot.loadHistory() })
onMounted(async () => {
  await tarot.load()
  if (!mounted) return
  timer = setInterval(() => {
    if (document.hidden) return
    if (tarot.analyzing) tarot.poll()
    if (++dailyTick >= 15) { dailyTick = 0; refresh() }
  }, 2000)
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('focus', refresh)
})
onBeforeUnmount(() => { mounted = false; clearInterval(timer); document.removeEventListener('visibilitychange', refresh); window.removeEventListener('focus', refresh) })
</script>

<template>
  <div class="page tarot-page" :class="{ 'tarot-lightweight': lightweight, 'tarot-desktop': !ui.isMobile }"><div ref="scrollArea" class="page-content tarot-content" @scroll.passive="updateReadingPosition">
    <header class="tarot-masthead">
      <div><h1>偶然，<br class="mobile-break" />也有回声。</h1><p>给生活一点新的视角。答案，依然在你手里。</p></div>
      <span class="masthead-mark" aria-hidden="true">✦</span>
      <div v-if="ui.isMobile" class="tarot-mobile-actions">
        <MobileSummaryButton />
        <MobileDesktopButton />
      </div>
    </header>
    <nav class="tarot-tabs" aria-label="塔罗功能">
      <template v-for="item in tabs" :key="item.id">
        <RouterLink v-if="item.to" :to="item.to">{{ item.name }} <small aria-hidden="true">↗</small></RouterLink>
        <button v-else type="button" :class="{ active: tab === item.id }" :aria-current="tab === item.id ? 'page' : undefined" @click="switchTab(item.id)">{{ item.name }}</button>
      </template>
    </nav>
    <div v-if="tarot.error" class="tarot-alert" role="alert"><p>{{ tarot.error }}</p><button v-if="!tarot.cards.length" @click="tarot.load">重新加载</button><RouterLink v-if="/配置|模型/.test(tarot.error)" to="/settings">前往模型设置</RouterLink></div>
    <p v-if="tarot.notice" class="tarot-notice" role="status">{{ tarot.notice }}</p>
    <section v-if="tab === 'daily' && recoveredCard" class="recovered-draw" aria-label="找回的抽牌">
      <button :aria-label="`放大找回的${recoveredCard.name}`" @click="showCard(recoveredCard, tarot.recoveredDaily.orientation)"><img :style="{ transform: tarot.recoveredDaily.orientation === 'reversed' ? 'rotate(180deg)' : undefined }" :src="tarotImage(recoveredCard.image_url)" :alt="recoveredCard.name" width="80" height="120" /></button>
      <div><small>{{ tarot.recoveredDaily.draw_date }} 的抽牌已找回</small><h2>{{ recoveredCard.name }} / {{ orientationLabel(tarot.recoveredDaily.orientation) }} · {{ recoveredPerspective.keyword }}</h2><p>{{ recoveredPerspective.headline }}</p><small>这张牌已保留在收藏册。今天的新牌仍由你主动抽取。</small></div>
    </section>
    <div v-if="tarot.loading && !tarot.cards.length" class="tarot-loading" role="status">正在展开牌桌…</div>
    <template v-else-if="tarot.cards.length">
      <section v-if="tab === 'daily'" class="tarot-stage" aria-labelledby="daily-title">
        <div class="card-stage"><div class="card-orbit" aria-hidden="true" /><Transition name="card-reveal" mode="out-in"><TarotCard :key="tarot.dailyCard?.id || 'back'" :card="todayDrawn ? tarot.dailyCard : null" :orientation="tarot.daily?.draw?.orientation" :disabled="tarot.busy" draw-label="点击牌背，抽取今日牌" @open="todayDrawn ? showCard($event, tarot.daily.draw.orientation) : openRitual('daily')" /></Transition><span class="stage-note">{{ todayDrawn ? '点击卡牌，放大欣赏' : '点击牌背，开启今天的相遇' }}</span></div>
        <div class="tarot-copy"><span class="date-ticket">{{ tarot.daily?.server_date?.replaceAll('-', '.') }} <small>今日牌签</small></span>
          <template v-if="todayDrawn && tarot.dailyCard"><h2 id="daily-title">{{ dailyPerspective.headline }}</h2><p class="card-meaning">{{ dailyPerspective.meaning }}</p><p class="small-action"><span>今天的小尝试</span>{{ dailyPerspective.action }}</p><div class="drawn-label">{{ tarot.dailyCard.name }} / {{ orientationLabel(tarot.daily.draw.orientation) }} · {{ dailyPerspective.keyword }}<span>今天已抽取</span></div><p class="tarot-fine">每天 00:00（北京时间）迎来新牌。抽到的牌会收入收藏。</p><RouterLink class="tarot-text-button" :to="collectionRoute">去收藏册看看 ↗</RouterLink></template>
          <template v-else><h2 id="daily-title">今天的故事，<br />从哪一面开始？</h2><p class="card-meaning">停一小会儿，翻开属于今天的一张牌。<br />把它当作一句鼓励，或闲聊的新话题。</p><button class="tarot-cta" :disabled="tarot.busy" @click="openRitual('daily')">{{ tarot.busy ? '正在翻开…' : '抽取今日牌' }}<span aria-hidden="true">✦</span></button><p class="tarot-fine">每天随机一张，抽取后不可更换。只有每日牌解锁收藏。</p></template>
        </div>
      </section>
      <section v-else-if="tab === 'question'" class="tarot-stage question-stage" aria-labelledby="question-title">
        <div class="question-card-slot">
          <div class="card-stage" :class="{ 'card-stage-reading': tarot.questionCard && readingInView }">
            <div class="card-orbit" aria-hidden="true" />
            <div class="question-card-face">
              <Transition name="card-reveal" mode="out-in"><TarotCard :key="tarot.reading?.reading_id || 'back'" :card="tarot.questionCard" :orientation="tarot.reading?.orientation" :disabled="tarot.busy" draw-label="点击牌背，默念一个问题" @open="tarot.questionCard ? showCard($event, tarot.reading.orientation) : openRitual('question')" /></Transition>
            </div>
            <span class="stage-note">{{ tarot.questionCard ? `${tarot.questionCard.name} / ${orientationLabel(tarot.reading.orientation)} · ${questionPerspective.keyword}` : '点击牌背，把问题留在心里' }}</span>
            <button v-if="tarot.reading" class="tarot-text-button" :disabled="tarot.busy || tarot.analyzing" @click="openRitual('question')">为另一个问题抽牌 ↗</button>
          </div>
        </div>
        <div ref="questionForm" class="tarot-copy"><h2 id="question-title">问一问，<br />另一种可能。</h2>
          <template v-if="!tarot.reading"><p class="card-meaning">心里想一个问题，再翻一张牌。<br />不必说出来，也能看看它带来的启发。</p><button class="tarot-cta" :disabled="tarot.busy" @click="openRitual('question')">{{ tarot.busy ? '正在翻开…' : '心里有个问题，抽一张' }}<span aria-hidden="true">✦</span></button><p class="tarot-fine">单张牌，轻巧直接。这里的抽牌不会解锁收藏。</p></template>
          <template v-else><p class="question-meaning">{{ questionPerspective?.meaning }}</p><p class="small-action"><span>此刻的小尝试</span>{{ questionPerspective?.action }}</p><label class="question-label" for="tarot-question">愿意说说你的问题吗？<small>可选</small></label><textarea id="tarot-question" v-model="tarot.question" maxlength="500" rows="3" :disabled="tarot.busy || tarot.analyzing" placeholder="比如：想学画画，又有点担心坚持不下去…" /><span class="question-count">{{ [...tarot.question].length }} / 500</span>
            <TarotReferenceSettings :preferences="tarot.preferences" :saving="tarot.saving" :disabled="tarot.busy || tarot.analyzing" @save="tarot.savePreferences" />
            <button class="tarot-cta" :disabled="!tarot.question.trim() || tarot.busy || tarot.analyzing || tarot.saving" @click="tarot.analyze">{{ tarot.analyzing ? '正在整理这份启发…' : tarot.busy ? '正在提交…' : tarot.analysis ? '重新解读这张牌' : '看看这张牌的启发' }}<span aria-hidden="true">↗</span></button>
            <p v-if="tarot.analyzing" class="tarot-fine" role="status">可以离开再回来，解读完成后会保留在这里。</p>
          </template>
        </div>
        <section v-if="tarot.analysis" ref="readingPanel" class="tarot-reading" aria-label="问题解读" aria-live="polite">
          <h3>这张牌，想起了什么</h3><p class="reading-question">{{ tarot.analysis.question }}</p><p v-if="terminalMessage" class="reading-status">{{ terminalMessage }}</p><p v-else-if="tarot.analyzing">正在结合你的问题整理启发…</p><p v-else class="reading-text">{{ tarot.analysis.text }}</p>
          <div v-if="tarot.analysis.status === 'completed' && tarot.analysis.sources?.length" class="tarot-sources"><span>参考了这些生活片段</span><button v-for="item in tarot.analysis.sources" :key="item.ref" @click="source = item"><b>[{{ item.ref }}]</b> {{ item.title }}<small>{{ tarotDate(item.date) }} ↗</small></button></div>
          <p v-for="(item, i) in tarot.analysis.notices" :key="i" class="tarot-fine">{{ item }}</p>
        </section>
      </section>
      <TarotHistory v-else-if="tab === 'history'" @inspect="showCard" @source="source = $event" />
      <footer class="tarot-footer">牌提供一个视角，生活由你决定。</footer>
    </template>
    <TarotRitual v-if="ritual" :mode="ritual.mode" :result="ritual.result" :error="ritual.error" @confirm="confirmRitual" @close="ritual = null" @inspect="showCard" />
    <TarotGalleryDialog :card="gallery" :orientation="galleryOrientation" :entry="collectionEntry(gallery?.id)" @close="gallery = null" />
    <TarotSourceDialog :source="source" :analysis-id="tab === 'history' ? tarot.historyAnalysis?.analysis_id : tarot.analysis?.analysis_id" @close="source = null" @refresh="tab === 'history' ? tarot.selectHistoryVersion(tarot.historyAnalysis.analysis_id) : tarot.poll()" />
  </div></div>
</template>

<style scoped>
:global(.presentation-mode-mobile .tarot-masthead .masthead-mark) { display: none; }
.tarot-mobile-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.tarot-page{flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden}
.tarot-content{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior-y:contain;-webkit-overflow-scrolling:touch;padding-bottom:40px}
.tarot-page{color:#f0f6ff}.tarot-content{position:relative;container-type:inline-size}.tarot-masthead{display:flex;justify-content:space-between;align-items:center;padding:28px 0 24px;gap:16px}.tarot-masthead h1{margin:0;font-size:clamp(30px,4.4vw,60px);font-weight:950;letter-spacing:-.06em;transform:skew(-5deg)}.tarot-masthead p{margin:14px 0 0;color:#acc7ef;font-size:13px;line-height:1.8}.mobile-break{display:none}.masthead-mark{color:#50edfa;font-size:100px;line-height:1;transform:rotate(-12deg);margin-right:4%}.tarot-tabs{display:flex;gap:8px;flex-wrap:wrap;border-bottom:1px solid #91bdf94d;padding:0 0 16px}.tarot-tabs :is(button,a){display:inline-block;text-align:center;font-size:17px;font-weight:800;color:#9ebce6;padding:12px 25px;transform:skew(-8deg);white-space:nowrap}.tarot-tabs :is(button,a).active{background:#50edfa;color:#06123f;box-shadow:4px 4px 0 #1762ff}.tarot-tabs small{font:700 14px var(--font-display);margin-left:8px}.tarot-alert{margin:20px 0;padding:12px 18px;border-left:4px solid #ffb4c6;background:#53263a;color:#fff;line-height:1.7}.tarot-alert p{margin:0}.tarot-alert button,.tarot-alert a{display:inline-block;color:#fff;text-decoration:underline;margin-top:8px}.tarot-notice{font-size:13px;color:#50edfa}.tarot-loading{padding:90px 0;text-align:center;color:#bed5fa}.tarot-stage{display:grid;grid-template-columns:minmax(230px,.95fr) minmax(260px,1fr);gap:30px 6%;align-items:center;padding:46px 10px 30px;max-width:1100px;margin:auto}.card-stage{position:relative;min-width:0;display:flex;align-items:center;flex-direction:column;padding:28px 28px 12px;isolation:isolate}.card-orbit{position:absolute;width:110%;height:68%;top:12%;z-index:-1;border:1px solid #50edfa65;border-radius:50%;transform:rotate(-30deg);background:repeating-linear-gradient(125deg,transparent 0 18px,#50edfa07 18px 19px)}.card-orbit:after{content:'✦';position:absolute;top:0;right:12%;font-size:36px;line-height:1;color:#50edfa}.stage-note{display:block;text-align:center;font-size:11px;letter-spacing:.08em;color:#adc8ee;margin-top:28px}.tarot-copy{padding:10px 0}.date-ticket{display:inline-flex;align-items:center;gap:14px;font:italic 700 24px var(--font-display);color:#50edfa}.date-ticket small{font:12px var(--font);border-left:1px solid #50edfa;padding-left:14px}.tarot-copy h2{font-size:clamp(30px,3.5vw,47px);font-weight:900;line-height:1.3;letter-spacing:-.04em;margin:24px 0 20px}.card-meaning{font-size:16px;line-height:1.95;color:#c6d9f5;max-width:34em}.small-action{border-left:3px solid #50edfa;padding:4px 0 4px 16px;margin:28px 0;font-size:16px;line-height:1.8}.small-action>span{display:block;font-size:12px;color:#50edfa;margin-bottom:5px}.drawn-label{display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;font-size:14px;font-weight:700}.drawn-label>span{font-size:12px;color:#50edfa}.tarot-cta{display:flex;justify-content:space-between;align-items:center;gap:20px;min-height:53px;min-width:230px;max-width:100%;padding:15px 22px;margin-top:25px;background:#50edfa;color:#06123f;font-size:16px;font-weight:900;box-shadow:5px 5px 0 #1762ff;clip-path:polygon(4% 0,100% 0,96% 100%,0 100%)}.tarot-cta>span{font-size:24px;line-height:1}.tarot-cta:disabled{opacity:.5;cursor:default}.tarot-fine{font-size:12px;line-height:1.8;color:#a0bde6;margin-top:16px}.tarot-text-button{display:inline-block;font-size:13px;color:#50edfa;padding:12px 0;border-bottom:1px solid #50edfa70}.tarot-text-button:disabled{opacity:.5}.tarot-footer{text-align:center;color:#86a6d4;font-size:12px;letter-spacing:.12em;padding:35px 0 18px}.question-stage{align-items:start}.question-stage .tarot-copy h2{margin-top:5px}.question-meaning{font-size:14px;color:#c6d9f5;line-height:1.9;margin-bottom:24px}.question-label{font-size:14px;display:flex;justify-content:space-between;margin-bottom:10px}.question-label small{font-size:11px;color:#9ab7e2}.tarot-copy textarea{display:block;width:100%;min-height:100px;resize:vertical;border:1px solid #5481be;background:#04163e80;color:#f0f6ff;padding:13px;font:14px/1.7 var(--font);border-radius:0}.tarot-copy textarea::placeholder{color:#829fce}.question-count{display:block;text-align:right;font-size:11px;color:#9bb6df;margin-top:6px}.tarot-reading{grid-column:1/-1;max-width:780px;width:100%;margin:16px auto 0;background:#092e6b;padding:28px 32px;border-top:4px solid #50edfa;box-shadow:10px 10px 0 #04143570}.tarot-reading h3{font-size:22px;line-height:1.6;margin:0 0 10px}.reading-question{font-size:13px;color:#9fc7ef;padding-bottom:16px;border-bottom:1px solid #5295cb55;overflow-wrap:anywhere}.reading-text{font-size:16px;line-height:2;white-space:pre-wrap;overflow-wrap:anywhere}.reading-status{line-height:1.9;color:#ffd1df}.tarot-sources{display:flex;flex-direction:column;gap:8px;margin-top:24px}.tarot-sources>span{font-size:12px;color:#9fc7ef}.tarot-sources button{padding:12px;background:#041d4b;text-align:left;color:#d0e9ff;font-size:13px;line-height:1.8;overflow-wrap:anywhere}.tarot-sources b{color:#50edfa}.tarot-sources small{display:block;font-size:11px;color:#9fc7ef}.card-reveal-enter-active{animation:tarot-reveal .55s cubic-bezier(.2,.7,.2,1)}.card-reveal-leave-active{transition:opacity .15s}.card-reveal-leave-to{opacity:0}@keyframes tarot-reveal{from{opacity:0;transform:perspective(900px) rotateY(80deg) rotate(-5deg)}to{opacity:1;transform:perspective(900px) rotateY(0) rotate(-5deg)}}
@container(max-width:650px){.tarot-masthead{padding-top:15px}.tarot-masthead h1{font-size:35px}.masthead-mark{font-size:75px;margin-right:0}.tarot-tabs :is(button,a){font-size:15px;padding:11px 14px;flex:1}.tarot-tabs small{font-size:12px;margin-left:4px}.tarot-stage{grid-template-columns:1fr;padding:15px 0 20px;gap:12px}.card-stage{padding:24px 45px 10px;max-width:340px;margin:auto;width:100%}.card-stage :deep(.tarot-card){max-width:220px}.tarot-copy{padding:14px 5px}.tarot-copy h2{font-size:32px;margin:18px 0}.card-orbit{width:95%}.card-meaning{font-size:15px}.tarot-cta{width:100%;margin-top:22px}.question-stage .card-stage :deep(.tarot-card){max-width:170px}.question-stage .tarot-copy h2{font-size:28px}.question-stage .tarot-copy h2 br{display:none}.tarot-reading{padding:22px 18px}}
@container(max-width:400px){.tarot-masthead h1{font-size:32px}.mobile-break{display:block}.tarot-masthead p{font-size:12px}.tarot-tabs :is(button,a){padding:10px 8px;font-size:14px}}
.tarot-lightweight .card-reveal-enter-active{animation:tarot-settle .22s ease-out both}
@keyframes tarot-settle{from{opacity:.7;transform:translateY(4px) rotate(-5deg)}}
@media(prefers-reduced-motion:reduce){.card-reveal-enter-active,.tarot-lightweight .card-reveal-enter-active{animation:none}.card-reveal-leave-active{transition:none}}
.tarot-page button:focus-visible,.tarot-page a:focus-visible,.tarot-page textarea:focus-visible{outline:3px solid #fff;outline-offset:4px}
.recovered-draw{display:flex;align-items:center;gap:18px;margin-top:20px;padding:16px;background:#092e6b;border-left:3px solid #50edfa}.recovered-draw button{flex:none;width:80px;padding:0}.recovered-draw img{display:block;width:100%;height:auto}.recovered-draw h2{font-size:19px;margin:8px 0}.recovered-draw p{font-size:14px;margin:8px 0}.recovered-draw small{font-size:12px;line-height:1.8;color:#b4cff0}
.tarot-tabs :is(button,a){min-height:44px}
@container(max-width:650px){.tarot-tabs :is(button,a){flex:1 0 40%}}

.question-card-slot { display: contents; }
.question-card-face { display: grid; justify-items: center; width: 100%; max-width: 310px; }
.question-stage .card-orbit { pointer-events: none; }
@container (width > 650px) {
  .tarot-desktop .question-stage {
    grid-template-columns: minmax(220px, .8fr) minmax(0, 1.2fr);
    column-gap: clamp(24px, 4cqw, 50px);
  }
  .tarot-desktop .question-stage > .tarot-copy { min-width: 0; }
  .tarot-desktop .question-card-slot {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-self: stretch;
  }
  /* Keep the first row in place while the sticky card shrinks. */
  .tarot-desktop .question-stage:has(> .tarot-reading) .question-card-slot::before {
    content: '';
    grid-area: 1 / 1;
    align-self: start;
    width: min(calc(100% - 56px), 310px);
    aspect-ratio: 2 / 3;
    margin: 28px auto 102px;
    pointer-events: none;
  }
  .tarot-desktop .question-stage .card-stage { grid-area: 1 / 1; align-self: start; position: sticky; top: 20px; }
  .tarot-desktop .question-stage > .tarot-reading {
    max-width: none;
    margin-top: 0;
    padding: clamp(38px, 4.5cqw, 52px) clamp(30px, 6cqw, 84px) 34px;
  }
  .tarot-desktop .question-card-face {
    position: relative;
    inset-inline-start: 0;
    transform: translateY(0);
    transition: max-width .28s var(--motion-shift, ease-out), inset-inline-start .28s var(--motion-shift, ease-out), transform .28s var(--motion-shift, ease-out);
  }
  .tarot-desktop .question-stage .card-orbit { transition: opacity .2s ease-out; }
  .tarot-desktop .card-stage-reading .question-card-face {
    --reading-card-width: clamp(86px, 10cqw, 108px);
    max-width: var(--reading-card-width);
    inset-inline-start: calc((var(--reading-card-width) - 100%) / 2);
    transform: translateY(52px);
  }
  .tarot-desktop .card-stage-reading .card-orbit { opacity: 0; }
  .tarot-desktop .card-stage-reading :is(.stage-note, .tarot-text-button),
  .tarot-desktop .card-stage-reading :deep(.card-caption) { display: none; }
  .tarot-desktop .card-stage-reading .question-card-face :deep(.tarot-card) {
    transform: rotate(-3deg);
    box-shadow: 6px 8px 0 #03133865;
  }
  @media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
    .tarot-desktop .card-stage-reading .question-card-face:hover :deep(.tarot-card:not(:disabled)) {
      transform: perspective(380px) rotateY(-18deg) rotate(2deg) translateY(-3px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .tarot-desktop .question-card-face,
    .tarot-desktop .question-stage .card-orbit { transition: none; }
  }
}
</style>
