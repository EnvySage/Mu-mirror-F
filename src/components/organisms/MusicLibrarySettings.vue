<script setup>
import { computed, inject, ref } from 'vue'
import { musicPlayerKey } from '@/composables/useMusicPlayer'
import { MUSIC_ACCEPT, TRACK_LIMIT } from '@/utils/musicLibrary'
import MusicArtwork from '@/components/atoms/MusicArtwork.vue'

const player = inject(musicPlayerKey)
const localTracks = computed(() => player.tracks.filter(track => !track.demo))
const picker = ref(null)

function importSelection(event) {
  player.addFiles(event.target.files)
  event.target.value = ''
}
</script>

<template>
  <section class="library" aria-label="本地音乐">
    <header>
      <div><strong>我的曲库 <small>{{ localTracks.length }} / {{ TRACK_LIMIT }}</small></strong>
        <p>从音频读取歌名、艺人和封面。歌曲仅保存在此浏览器。</p></div>
      <button type="button" class="library-add" :disabled="player.busy || localTracks.length >= TRACK_LIMIT"
        @click="picker.click()">添加歌曲</button>
      <input ref="picker" type="file" :accept="MUSIC_ACCEPT" multiple hidden @change="importSelection">
    </header>
    <ul v-if="localTracks.length">
      <li v-for="track in localTracks" :key="track.id">
        <MusicArtwork :src="track.coverUrl" class="library-art" />
        <div class="library-track"><b>{{ track.title }}</b><small v-if="track.artist || track.album">{{ [track.artist, track.album].filter(Boolean).join(' · ') }}</small></div>
        <button type="button" class="library-remove" :aria-label="`移除 ${track.title}`" :disabled="player.busy" @click="player.remove(track.id)">移除</button>
      </li>
    </ul>
    <p role="status" class="library-status">{{ player.libraryMessage }}</p>
  </section>
</template>

<style scoped>
.library { padding: 8px 12px 2px; color: #12264a; }
.library header, .library li { display: flex; align-items: center; gap: 12px; }
.library header > div, .library-track { flex: 1; min-width: 0; }
.library strong { font-size: 16px; }
.library strong small { margin-left: 5px; font: 12px var(--font-mono); color: #486079; white-space: nowrap; }
.library header p, .library-status, .library-track small { margin: 4px 0 0; font-size: 12px; line-height: 1.5; color: #475c75; }
.library-add { flex: none; padding: 8px 12px; background: #142e5a; color: #fff; font-weight: 700; }
.library-add:disabled { opacity: .5; }
.library ul { list-style: none; padding: 0; margin: 14px 0 0; border-top: 1px solid #bac6ce; }
.library li { min-height: 48px; padding: 5px 0; border-bottom: 1px solid #cad1d7; }
.library-art { flex: none; width: 35px; }
.library-track :is(b, small) { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.library-track b { font-size: 14px; }
.library-track small { margin: 1px 0 0; }
.library-remove { padding: 8px; font-size: 12px; color: #4b5570; }
.library-remove:hover { color: #a72956; }
.library button:focus-visible { outline: 2px solid #205cb4; outline-offset: 2px; }
.library-status:not(:empty) { padding-top: 5px; }
</style>
