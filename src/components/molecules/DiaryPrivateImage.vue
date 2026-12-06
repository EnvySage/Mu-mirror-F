<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { fetchDiaryImageBlob } from '@/api/vault'

const props = defineProps({
  imageId: { type: String, required: true },
  alt: { type: String, default: '' },
  thumbnail: Boolean,
  passive: Boolean,
})
const emit = defineEmits(['load'])
const target = ref(null)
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
onMounted(waitForVisibility)
watch(() => [props.imageId, props.thumbnail], waitForVisibility)
onBeforeUnmount(reset)
</script>

<template>
  <span ref="target" class="diary-private-image" :class="{ 'diary-image-thumbnail': thumbnail }">
    <img v-if="state === 'loaded'" :src="url" :alt="alt" decoding="async" @load="emit('load')" @error="state = 'failed'">
    <span v-else-if="state === 'deleted'" role="status">图片已删除</span>
    <span v-else-if="state === 'failed' && passive">无法显示图片</span>
    <button v-else-if="state === 'failed'" type="button" @click.stop="load">重试加载图片</button>
    <span v-else :aria-label="alt || '日记图片'">{{ state === 'loading' ? '正在加载图片…' : '日记图片' }}</span>
  </span>
</template>

<style scoped>
.diary-private-image { display:inline-grid; place-items:center; max-width:100%; min-width:min(10rem,100%); min-height:3rem; margin-block:.25em; vertical-align:middle; background:#dbe8ec55; color:#375875; font:500 12px/1.4 var(--font); }
.diary-private-image img { display:block; max-width:100%; max-height:68dvh; object-fit:contain; }
.diary-image-thumbnail { width:100%; height:100%; min-width:0; min-height:0; margin:0; }
.diary-image-thumbnail img { width:100%; height:100%; max-height:none; object-fit:cover; }
.diary-private-image button { padding:.35em .6em; color:#203f72; text-decoration:underline; }
</style>
