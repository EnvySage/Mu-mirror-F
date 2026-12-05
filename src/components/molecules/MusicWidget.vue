<script setup>
import { onClickOutside } from '@vueuse/core'
import { computed, ref, useId } from 'vue'
import MusicArtwork from '@/components/atoms/MusicArtwork.vue'

const props = defineProps({ player: { type: Object, required: true } })
const expanded = ref(false)
const listOpen = ref(false)
const detailsId = useId()
const listId = useId()
const widget = ref(null)
const disclosure = ref(null)
const listButton = ref(null)

onClickOutside(widget, () => { listOpen.value = false })

const playedPct = computed(() => {
  const duration = props.player.duration
  if (!duration) return '0%'
  const pct = Math.min(100, Math.max(0, (props.player.elapsed / duration) * 100))
  return `${pct.toFixed(2)}%`
})

const hudTag = computed(() => {
  if (!props.player.current) return 'STANDBY'
  return props.player.playing ? 'NOW PLAY' : 'PAUSED'
})

function toggleBanner() {
  expanded.value = !expanded.value
  if (!expanded.value) listOpen.value = false
}

function selectTrack(id) {
  props.player.select(id)
  listOpen.value = false
  listButton.value?.focus()
}

function time(seconds) {
  const whole = Math.floor(seconds || 0)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

function collapseOnEscape(event) {
  if (!expanded.value) return
  event.preventDefault()
  event.stopPropagation()
  if (listOpen.value) {
    listOpen.value = false
    listButton.value?.focus()
  } else {
    expanded.value = false
    disclosure.value?.focus()
  }
}
</script>

<template>
  <section
    ref="widget"
    class="music-widget"
    :class="{ 'music-open': expanded, 'is-playing': player.playing, 'has-track': !!player.current }"
    aria-label="音乐播放器"
    @keydown.esc="collapseOnEscape"
  >
    <div class="music-dock" :style="{ '--played': playedPct }">
      <div class="music-chassis" aria-hidden="true">
        <MusicArtwork v-if="player.current?.coverUrl" class="chassis-ambient" :src="player.current.coverUrl" />
        <span class="chassis-grid" />
        <span class="chassis-rail" />
      </div>

      <div class="music-idle-hud" aria-hidden="true">
        <div class="idle-meta">
          <span class="idle-tag">{{ hudTag }}</span>
          <span class="music-eq">
            <i />
            <i />
            <i />
          </span>
          <span class="idle-cue">CTRL ▸</span>
        </div>
        <strong class="idle-title">{{ player.current?.title || '暂无本地曲目' }}</strong>
        <small class="idle-sub">
          {{ player.current ? (player.current.artist || player.current.album || '本地音轨') : '设置 → 本地音乐 · 点击展开' }}
        </small>
      </div>

      <button
        ref="disclosure"
        type="button"
        class="music-disclosure"
        :aria-expanded="expanded"
        :aria-controls="detailsId"
        :aria-label="expanded ? '收起音乐' : '展开音乐'"
        :title="expanded ? '收起音乐' : '展开音乐'"
        @click="toggleBanner"
      >
        <span class="music-disc" aria-hidden="true">
          <MusicArtwork class="disc-label" :src="player.current?.coverUrl" />
        </span>
        <span class="disc-collapse-hint" aria-hidden="true">‹</span>
      </button>

      <div :id="detailsId" class="music-band" :inert="!expanded">
        <div :key="player.current?.id" class="music-heading" aria-live="polite">
          <strong class="music-title" :title="player.current?.title">{{ player.current?.title || '曲库为空' }}</strong>
          <span v-if="player.current" class="music-time">{{ time(player.elapsed) }} / {{ time(player.duration) }}</span>
          <small v-else class="music-empty-hint">前往设置 → 本地音乐</small>
        </div>

        <div class="music-actions">
          <template v-if="player.current">
            <button type="button" class="music-icon" aria-label="上一首" :disabled="!player.hasPrevious" @click="player.step(-1)">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2v14H6zm3 7 10-7v14z" /></svg>
            </button>
            <button
              type="button"
              class="music-icon music-primary"
              :aria-label="player.playing ? '暂停音乐' : '播放音乐'"
              @click="player.toggle()"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path v-if="player.playing" d="M7 5h4v14H7zm6 0h4v14h-4z" />
                <path v-else d="m8 5 11 7-11 7z" />
              </svg>
            </button>
            <button type="button" class="music-icon" aria-label="下一首" :disabled="!player.hasNext" @click="player.step(1)">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 10 7-10 7zm11 0h2v14h-2z" /></svg>
            </button>
            <button type="button" class="music-icon" :aria-label="player.muted ? '取消静音' : '静音'" @click="player.toggleMute()">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 9h4l5-4v14l-5-4H4z" />
                <path v-if="player.muted" class="music-stroke" d="m16 9 5 6m0-6-5 6" />
                <path v-else class="music-stroke" d="M16 9a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10" />
              </svg>
            </button>
          </template>
          <button
            ref="listButton"
            type="button"
            class="music-icon music-list-toggle"
            :aria-expanded="listOpen"
            :aria-controls="listId"
            aria-label="播放列表"
            @click="listOpen = !listOpen"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path class="music-stroke" d="M4 6h16M4 11h11M4 16h7" /><path d="m16 12 6 4-6 4z" /></svg>
          </button>
        </div>
      </div>

      <div v-if="player.current" class="music-timeline" :inert="!expanded">
        <input
          class="music-progress"
          type="range"
          min="0"
          :max="player.duration || 1"
          step="0.1"
          :style="{ '--played': playedPct }"
          :value="player.elapsed"
          :disabled="!player.duration"
          aria-label="播放进度"
          :aria-valuetext="time(player.elapsed) + ' / ' + time(player.duration)"
          @input="player.seek($event.target.value)"
        />
      </div>
    </div>

    <Transition name="music-float">
      <section v-show="listOpen" :id="listId" class="music-list" :inert="!listOpen" aria-label="播放列表">
        <header class="music-list-head">
          <h3>QUEUE / 播放列表</h3>
          <small>{{ player.tracks.length }} 首</small>
        </header>
        <ul v-if="player.tracks.length" class="music-queue">
          <li v-for="track in player.tracks" :key="track.id">
            <button
              type="button"
              class="music-track"
              :aria-label="`播放 ${track.title}`"
              :aria-current="track.id === player.current?.id ? 'true' : undefined"
              @click="selectTrack(track.id)"
            >
              <MusicArtwork :src="track.coverUrl" class="queue-cover" />
              <span class="queue-credit"><b>{{ track.title }}</b><small v-if="track.artist">{{ track.artist }}</small></span>
              <span v-if="track.id === player.current?.id" class="queue-cue" aria-hidden="true">◂</span>
            </button>
          </li>
        </ul>
        <p v-else class="music-list-note">还没有歌曲</p>
      </section>
    </Transition>
    <p v-if="expanded && player.error" class="music-error" role="status">{{ player.error }}</p>
  </section>
</template>

<style scoped src="@/assets/styles/music-widget.css"></style>
