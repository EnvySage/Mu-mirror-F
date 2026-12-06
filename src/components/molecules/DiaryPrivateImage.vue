<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { fetchDiaryImageBlob } from '@/api/vault'

const props = defineProps({
  imageId: { type: String, required: true },
  alt: { type: String, default: '' },
  thumbnail: Boolean,
  passive: Boolean,
  zoomable: Boolean,
})
const emit = defineEmits(['load'])
const target = ref(null)
const zoomer = ref(null)
const url = ref('')
const state = ref('waiting')
let observer
let controller

function reset() {
  observer?.disconnect()
  controller?.abort()
  if (url.value) URL.revokeObjectURL(url.value)
  observer = controller = undefined
  url.value = ''
}
async function load() {
  reset()
  const request = new AbortController()
  controller = request
  state.value = 'loading'
  try {
    const blob = await fetchDiaryImageBlob(props.imageId, props.thumbnail, request.signal)
    if (request.signal.aborted) return
    url.value = URL.createObjectURL(blob)
    state.value = 'loaded'
  } catch (error) {
    if (!request.signal.aborted) state.value = error.code === 404 || error.code === 410 ? 'deleted' : 'failed'
  }
}
function waitForVisibility() {
  reset()
  state.value = 'waiting'
  if (!target.value) return
  if (typeof IntersectionObserver === 'undefined') {
    void load()
    return
  }
  observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) void load()
  }, { rootMargin: '80px' })
  observer.observe(target.value)
}
function openZoom() {
  if (!props.zoomable || props.thumbnail) return
  void nextTick().then(() => {
    if (zoomer.value && !zoomer.value.open) zoomer.value.showModal()
  })
}
onMounted(waitForVisibility)
watch(() => [props.imageId, props.thumbnail], waitForVisibility)
onBeforeUnmount(reset)
</script>

<template>
  <span ref="target" class="diary-private-image" :class="{ 'diary-image-thumbnail': thumbnail }">
    <button v-if="state === 'loaded' && zoomable && !thumbnail" type="button" class="diary-image-open" :aria-label="'放大图片 ' + (alt || '日记图片')" @click.stop="openZoom"><img :src="url" :alt="alt" decoding="async" @load="emit('load')" @error="state = 'failed'"></button>
    <img v-else-if="state === 'loaded'" :src="url" :alt="alt" decoding="async" @load="emit('load')" @error="state = 'failed'">
    <span v-else-if="state === 'deleted'" role="status">图片已删除</span>
    <span v-else-if="state === 'failed' && passive">无法显示图片</span>
    <button v-else-if="state === 'failed'" type="button" @click.stop="load">重试加载图片</button>
    <span v-else :aria-label="alt || '日记图片'">{{ state === 'loading' ? '正在加载图片…' : '日记图片' }}</span>
    <Teleport to="body">
      <dialog v-if="zoomable" ref="zoomer" class="diary-image-viewer" :aria-label="alt || '查看日记图片'" @keydown.esc.stop @click.self="zoomer.close()">
        <img v-if="url" :src="url" :alt="alt">
      </dialog>
    </Teleport>
  </span>
</template>

<style scoped>
.diary-private-image { display:inline-grid; place-items:center; max-width:100%; min-width:min(10rem,100%); min-height:3rem; margin-block:.25em; vertical-align:middle; background:#dbe8ec55; color:#375875; font:500 12px/1.4 var(--font); }
.diary-private-image img { display:block; max-width:100%; max-height:68dvh; object-fit:contain; }
.diary-image-open { display:block; max-width:100%; padding:0; background:none; border:0; cursor:zoom-in; }
.diary-image-open:focus-visible { outline:2px solid #447cb6; outline-offset:2px; }
.diary-image-viewer { position:fixed; inset:0; width:min(96vw,1400px); max-width:none; max-height:96dvh; margin:auto; padding:0; background:transparent; border:0; }
.diary-image-viewer::backdrop { background:#08182bbb; }
.diary-image-viewer img { display:block; max-width:96vw; max-height:96dvh; margin:auto; object-fit:contain; }
.diary-image-thumbnail { width:100%; height:100%; min-width:0; min-height:0; margin:0; }
.diary-image-thumbnail img { width:100%; height:100%; max-height:none; object-fit:cover; }
.diary-private-image button { padding:.35em .6em; color:#203f72; text-decoration:underline; }
</style>
