import { useEventListener, useMediaControls } from '@vueuse/core'
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { editLibrary, isAudio, readLibrary, readTrack, TRACK_LIMIT } from '@/utils/musicLibrary'

export const musicPlayerKey = Symbol('music-player')

/** The layout owns one audio element so its pages can change during playback. */
export function useMusicPlayer({ account, preview = false }) {
  const demoTrack = { id: 'preview', title: '两个音符', artist: 'Mirror', url: '/preview/two-notes.wav', demo: true }
  const tracks = ref([])
  const activeId = ref(null)
  const error = ref('')
  const busy = ref(false)
  const libraryMessage = ref('')
  let generation = 0
  const audio = new Audio()
  audio.preload = 'metadata'
  const { currentTime: elapsed, duration: mediaDuration, playing: mediaPlaying, muted, ended } = useMediaControls(audio)
  const duration = computed(() => Number.isFinite(mediaDuration.value) ? mediaDuration.value : 0)
  const playing = computed(() => mediaPlaying.value && !ended.value)
  let playAttempt = 0

  const index = computed(() => tracks.value.findIndex(track => track.id === activeId.value))
  const current = computed(() => tracks.value[index.value] ?? null)
  const hasPrevious = computed(() => index.value > 0)
  const hasNext = computed(() => index.value >= 0 && index.value < tracks.value.length - 1)

  function pause() {
    playAttempt += 1
    audio.pause()
  }

  function play() {
    if (!current.value) return
    const attempt = ++playAttempt
    error.value = ''
    if (audio.ended) audio.currentTime = 0
    audio.play().catch(cause => {
      if (attempt !== playAttempt || cause.name === 'AbortError') return
      error.value = '这首音频无法播放，请换一首或重新添加。'
    })
  }

  function toggle() {
    if (audio.paused || audio.ended) play()
    else pause()
  }

  function load(track, autoplay = false) {
    if (track?.id === activeId.value) {
      if (autoplay) play()
      return
    }
    pause()
    activeId.value = track?.id ?? null
    elapsed.value = mediaDuration.value = 0
    error.value = ''
    if (track) audio.src = track.url
    else audio.removeAttribute('src')
    audio.load()
    if (autoplay) play()
  }

  function select(id) {
    const track = tracks.value.find(item => item.id === id)
    if (track) load(track, true)
  }

  function step(offset, autoplay = !audio.paused && !audio.ended) {
    const track = tracks.value[index.value + offset]
    if (track) load(track, autoplay)
  }

  function seek(value) {
    const seconds = Number(value)
    if (!duration.value || !Number.isFinite(seconds)) return
    elapsed.value = Math.max(0, Math.min(seconds, duration.value))
  }

  function release(track) {
    if (!track.demo) URL.revokeObjectURL(track.url)
    if (track.coverUrl) URL.revokeObjectURL(track.coverUrl)
  }

  function displayLibrary(saved) {
    const previous = tracks.value
    const previousIndex = index.value
    const resume = !audio.paused && !audio.ended
    tracks.value = saved === undefined && preview ? [demoTrack] : (saved ?? []).map(entry =>
      previous.find(track => track.id === entry.id) ?? {
        id: entry.id, title: entry.title, artist: entry.artist, album: entry.album,
        url: URL.createObjectURL(entry.file), coverUrl: entry.cover && URL.createObjectURL(entry.cover),
      })
    if (!current.value) load(tracks.value[Math.max(0, previousIndex)] ?? tracks.value.at(-1), resume)
    previous.filter(old => !tracks.value.some(track => track.id === old.id)).forEach(release)
  }

  async function addFiles(files) {
    const owner = account()
    if (busy.value || owner == null) return
    const selected = Array.from(files)
    const audioFiles = selected.filter(isAudio)
    if (!audioFiles.length) {
      libraryMessage.value = '请选择音频文件。'
      return
    }
    const run = generation
    busy.value = true
    libraryMessage.value = '正在读取歌曲信息…'
    try {
      const available = TRACK_LIMIT - tracks.value.filter(track => !track.demo).length
      const additions = await Promise.all(audioFiles.slice(0, available).map(readTrack))
      if (run !== generation) return
      const saved = await editLibrary(String(owner), list => [...list, ...additions])
      if (run !== generation) return
      displayLibrary(saved)
      const count = additions.filter(entry => saved.some(item => item.id === entry.id)).length
      const notes = [`已添加 ${count} 首。`]
      if (audioFiles.length > count) notes.push(`最多保存 ${TRACK_LIMIT} 首，多出的歌曲已跳过。`)
      if (selected.length > audioFiles.length) notes.push('已跳过非音频文件。')
      libraryMessage.value = notes.join('')
    } catch {
      if (run === generation) libraryMessage.value = '歌曲未保存，请检查浏览器存储空间后重试。'
    } finally {
      if (run === generation) busy.value = false
    }
  }

  async function remove(id) {
    const owner = account()
    if (busy.value || owner == null) return
    const run = generation
    busy.value = true
    try {
      const saved = await editLibrary(String(owner), list => list.filter(track => track.id !== id))
      if (run !== generation) return
      displayLibrary(saved)
      libraryMessage.value = '已移除歌曲。'
    } catch {
      if (run === generation) libraryMessage.value = '移除失败，请重试。'
    } finally {
      if (run === generation) busy.value = false
    }
  }

  function toggleMute() {
    muted.value = !muted.value
  }

  watch(ended, finished => { if (finished && hasNext.value) step(1, true) })
  useEventListener(audio, 'error', () => {
    if (audio.error && current.value) error.value = '这首音频无法播放，请换一首或重新添加。'
  })
  watch(account, async owner => {
    const run = ++generation
    displayLibrary([])
    libraryMessage.value = ''
    busy.value = owner != null
    if (owner == null) return
    try {
      const saved = await readLibrary(String(owner))
      if (run === generation) displayLibrary(saved)
    } catch {
      if (run === generation) {
        displayLibrary(undefined)
        libraryMessage.value = '暂时无法读取本机曲库，请检查浏览器的存储权限。'
      }
    } finally {
      if (run === generation) busy.value = false
    }
  }, { immediate: true, flush: 'sync' })
  onBeforeUnmount(() => { generation += 1; displayLibrary([]) })

  return reactive({ tracks, current, playing, elapsed, duration, muted, error, busy, libraryMessage,
    hasPrevious, hasNext, addFiles, toggle, toggleMute, select, remove, step, seek })
}
