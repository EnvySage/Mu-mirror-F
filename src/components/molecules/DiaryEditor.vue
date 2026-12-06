<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { uploadDiaryImage } from '@/api/vault'
import { prepareDiaryImage } from '@/utils/diaryImageEncoding'
import { DIARY_IMAGE_LIMIT, diaryContentFromDisplay, diaryDisplayText, diaryImageIssue, diaryImageTokens } from '@/utils/diaryMarkdown'
import DiaryMarkdown from './DiaryMarkdown.vue'
import DiaryPrivateImage from './DiaryPrivateImage.vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  disabled: Boolean,
  maxLength: { type: Number, default: 2000 },
  ariaLabel: { type: String, default: '日记内容' },
  placeholder: { type: String, default: '' },
  textareaClass: { type: String, default: '' },
  describedBy: { type: String, default: '' },
  imageOnly: Boolean,
  attachmentsOnly: Boolean,
  persistImages: { type: Function, default: undefined },
})
const emit = defineEmits(['update:modelValue', 'busy'])
const area = ref(null)
const picker = ref(null)
const viewer = ref(null)
const viewing = ref(null)
const preview = ref(false)
const status = ref('')
const error = ref('')
let controller
let disposed = false
const images = computed(() => diaryImageTokens(props.modelValue))
const displayValue = computed(() => diaryDisplayText(props.modelValue))
const issue = computed(() => diaryImageIssue(props.modelValue))
const busy = computed(() => Boolean(status.value))
const blocked = computed(() => props.disabled || busy.value)
const formats = [
  { label: '粗体', symbol: 'B', prefix: '**', suffix: '**', hint: '粗体文字' },
  { label: '斜体', symbol: 'I', prefix: '*', suffix: '*', hint: '斜体文字' },
  { label: '列表', symbol: '≡', linePrefix: '- ', hint: '列表项' },
  { label: '引用', symbol: '❞', linePrefix: '> ', hint: '引用文字' },
  { label: '链接', symbol: '↗', prefix: '[', suffix: '](https://example.com)', hint: '链接文字' },
]
watch(busy, value => emit('busy', value), { flush: 'sync' })
onBeforeUnmount(() => { disposed = true; controller?.abort(); emit('busy', false) })

async function focus(options) {
  preview.value = false
  await nextTick()
  area.value?.focus(options)
}
defineExpose({ focus, addFiles })

function selectText() {
  return { start: area.value?.selectionStart ?? displayValue.value.length, end: area.value?.selectionEnd ?? displayValue.value.length }
}
function format(selection) {
  const { start, end } = selectText()
  const content = displayValue.value
  const chosen = content.slice(start, end) || selection.hint
  const formatted = selection.linePrefix
    ? (start && content[start - 1] !== '\n' ? '\n' : '') + chosen.split('\n').map(line => selection.linePrefix + line).join('\n')
    : selection.prefix + chosen + selection.suffix
  const next = content.slice(0, start) + formatted + content.slice(end)
  if (next.length > props.maxLength) { error.value = '日记已达到字数上限'; return }
  error.value = ''
  void applyDisplay(next).then(() => focus()).then(() => area.value?.setSelectionRange(start, start + formatted.length))
    .catch(failure => { error.value = failure.message || '图片标记无效' })
}

async function changeImages(next, changes) {
  const problem = changes.added && diaryImageIssue(next)
  if (problem) throw new Error(problem)
  if (next.length > props.maxLength) throw new Error('图片标记加入后超过日记字数上限，请先精简正文')
  if (props.persistImages && (changes.added || changes.removed)) await props.persistImages(next, changes)
  if (!disposed && !props.imageOnly) {
    emit('update:modelValue', next)
    await nextTick()
  }
}
async function applyDisplay(nextDisplay, extraImage) {
  const { raw, removed } = diaryContentFromDisplay(nextDisplay, extraImage ? [...images.value, extraImage] : images.value)
  const changes = {}
  if (extraImage) changes.added = extraImage.id
  if (removed.length) changes.removed = removed
  await changeImages(raw, changes)
}
function placeholderRanges(text) {
  return [...text.matchAll(/\[图片\d+\]/g)].map(match => ({
    start: match.index, end: match.index + match[0].length,
  }))
}
function damagedImagePlaceholder(previous, next) {
  let prefix = 0
  while (prefix < previous.length && prefix < next.length && previous[prefix] === next[prefix]) prefix++
  let suffix = 0
  while (suffix < previous.length - prefix && suffix < next.length - prefix
    && previous[previous.length - 1 - suffix] === next[next.length - 1 - suffix]) suffix++
  const start = prefix
  const end = previous.length - suffix
  return placeholderRanges(previous).some(range => start < range.end && end > range.start
    && !(start <= range.start && end >= range.end))
}
async function onInput(event) {
  const nextDisplay = event.target.value
  error.value = ''
  if (damagedImagePlaceholder(displayValue.value, nextDisplay)) {
    error.value = '图片编号需要整体删除，请把光标放在编号后按退格键'
    await nextTick()
    if (area.value) area.value.value = displayValue.value
    return
  }
  try {
    await applyDisplay(nextDisplay)
  } catch (failure) {
    error.value = failure.message || '图片标记无效'
    await nextTick()
    if (area.value) area.value.value = displayValue.value
  }
}
function onKeydown(event) {
  if (blocked.value || (event.key !== 'Backspace' && event.key !== 'Delete')) return
  const text = displayValue.value
  const ranges = placeholderRanges(text)
  const { start, end } = selectText()
  if (!ranges.length) return
  if (start === end) {
    const hit = ranges.find(range => event.key === 'Backspace'
      ? start > range.start && start <= range.end
      : start >= range.start && start < range.end)
    if (!hit) return
    event.preventDefault()
    error.value = ''
    void applyDisplay(text.slice(0, hit.start) + text.slice(hit.end))
      .then(() => nextTick())
      .then(() => area.value?.setSelectionRange(hit.start, hit.start))
      .catch(failure => { error.value = failure.message || '图片未能移除，请重试' })
    return
  }
  const hit = ranges.find(range => start < range.end && end > range.start)
  if (!hit) return
  event.preventDefault()
  error.value = ''
  const from = Math.min(start, hit.start)
  const to = Math.max(end, hit.end)
  void applyDisplay(text.slice(0, from) + text.slice(to))
    .then(() => nextTick())
    .then(() => area.value?.setSelectionRange(from, from))
    .catch(failure => { error.value = failure.message || '图片未能移除，请重试' })
}
function viewImage(image) {
  viewing.value = image
  void nextTick().then(() => {
    if (viewer.value && !viewer.value.open) viewer.value.showModal()
  })
}
function closeViewer() {
  viewer.value?.close()
  viewing.value = null
}
function onViewerBackdrop(event) {
  if (event.target === viewer.value) closeViewer()
}
function pick() {
  error.value = ''
  if (images.value.length >= DIARY_IMAGE_LIMIT) { error.value = '一篇日记最多添加 6 张图片'; return }
  picker.value?.click()
}
async function addSelected(event) {
  const chosen = Array.from(event.target.files || [])
  event.target.value = ''
  await addFiles(chosen)
}
function onPaste(event) {
  const files = Array.from(event.clipboardData?.files || []).filter(file => file.type.startsWith('image/'))
  if (!files.length) return
  event.preventDefault()
  if (blocked.value) return
  void addFiles(files)
}
async function addFiles(chosen) {
  if (!chosen.length || blocked.value) return
  if (images.value.length + chosen.length > DIARY_IMAGE_LIMIT) { error.value = '一篇日记最多添加 6 张图片，请少选几张'; return }
  let insertion = selectText().end
  for (const match of displayValue.value.matchAll(/\[图片\d+\]/g)) {
    if (match.index < insertion && insertion < match.index + match[0].length) insertion = match.index + match[0].length
  }
  controller = new AbortController()
  error.value = ''
  try {
    for (const [index, file] of chosen.entries()) {
      status.value = '正在压缩 ' + (index + 1) + '/' + chosen.length + ' 张图片…'
      const encoded = await prepareDiaryImage(file)
      if (disposed || controller.signal.aborted) return
      status.value = '正在上传 ' + (index + 1) + '/' + chosen.length + ' 张图片…'
      const res = await uploadDiaryImage(encoded, controller.signal)
      if (disposed) return
      const rawId = res.data?.diary_image_id ?? res.data?.id
      if (typeof rawId !== 'string' && !Number.isSafeInteger(rawId)) throw new Error('暂时无法读取图片编号')
      const id = String(rawId)
      const label = '[图片' + (images.value.length + 1) + ']'
      const content = displayValue.value
      const before = content.slice(0, insertion)
      const after = content.slice(insertion)
      const prefix = before && !before.endsWith('\n') ? '\n' : ''
      const suffix = after && !after.startsWith('\n') ? '\n' : ''
      await applyDisplay(before + prefix + label + suffix + after, { id, text: file.name })
      await nextTick()
      insertion += prefix.length + label.length + suffix.length
    }
  } catch (failure) {
    if (!disposed) error.value = failure.message || '图片未能添加，请重试'
  } finally {
    if (!disposed) status.value = ''
  }
}
async function remove(image) {
  if (blocked.value) return
  status.value = '正在移除图片…'
  error.value = ''
  try {
    const { start, end } = image
    await changeImages(props.modelValue.slice(0, start) + props.modelValue.slice(end), { removed: [image.id] })
  } catch (failure) {
    error.value = failure.message || '图片未能移除，请重试'
  } finally {
    status.value = ''
  }
}
</script>

<template>
  <div class="diary-editor" :aria-busy="busy">
    <div class="diary-tools" role="group" :aria-label="imageOnly || attachmentsOnly ? '原始输入图片' : '日记编辑工具'">
      <template v-if="!imageOnly && !attachmentsOnly">
        <button v-for="tool in formats" :key="tool.label" type="button" :title="tool.label" :aria-label="tool.label" :disabled="blocked || preview" @pointerdown.prevent @click="format(tool)">{{ tool.symbol }}</button>
      </template>
      <button type="button" :disabled="blocked" @click="pick">插入图片</button>
      <button v-if="!imageOnly && !attachmentsOnly" type="button" class="diary-preview-tool" :aria-pressed="preview" :disabled="blocked" @click="preview ? focus() : preview = true">{{ preview ? '继续编辑' : '预览' }}</button>
      <input ref="picker" type="file" accept="image/*" multiple hidden @change="addSelected">
    </div>
    <DiaryMarkdown v-if="!attachmentsOnly && (preview || imageOnly)" class="diary-editor-preview" :source="modelValue" images />
    <textarea v-else-if="!attachmentsOnly" ref="area" :class="['diary-editor-input', textareaClass]" :value="displayValue" :aria-label="ariaLabel" :aria-describedby="describedBy || undefined" :placeholder="placeholder" :maxlength="maxLength" :disabled="blocked" @input="onInput" @keydown="onKeydown" @paste="onPaste" />
    <ul v-if="images.length" class="diary-attachment-list" aria-label="日记图片">
      <li v-for="(image, index) in images" :key="image.id + ':' + index" class="diary-attachment">
        <button type="button" class="diary-attachment-open" :aria-label="'放大图片 ' + (image.text || index + 1)" :disabled="blocked" @click="viewImage(image)">
          <DiaryPrivateImage :image-id="image.id" :alt="image.text" thumbnail />
          <span class="diary-attachment-caption"><b>图片{{ index + 1 }}</b><small>{{ image.text || '日记图片' }}</small></span>
        </button>
        <button type="button" :aria-label="'移除图片 ' + (image.text || image.id)" :disabled="blocked" @click="remove(image)">移除</button>
      </li>
    </ul>
    <dialog ref="viewer" class="diary-viewer" aria-label="查看日记图片" @keydown.esc.stop @close="viewing = null" @click="onViewerBackdrop">
      <div v-if="viewing" class="diary-viewer-card">
        <DiaryPrivateImage :image-id="viewing.id" :alt="viewing.text" passive />
        <p>{{ viewing.text || '日记图片' }}</p>
        <button type="button" @click="closeViewer">关闭</button>
      </div>
    </dialog>
    <p v-if="status" class="diary-editor-message" role="status">{{ status }}</p>
    <p v-if="error || issue" class="diary-editor-message diary-editor-error" role="alert">{{ error || issue }}</p>
  </div>
</template>

<style scoped>
.diary-editor { display:flex; flex:1; min-width:0; flex-direction:column; gap:6px; }
.diary-tools { display:flex; flex-wrap:wrap; align-items:center; gap:4px; padding-block:3px 5px; border-bottom:1px solid #7294a760; }
.diary-tools button,.diary-attachment > button { color:inherit; min-width:34px; min-height:36px; padding:0 8px; line-height:1.3; font-size:12px; font-weight:650; background:#6b93ad18; border:1px solid transparent; border-radius:3px; }
.diary-tools button:hover:not(:disabled),.diary-tools button[aria-pressed=true] { background:#6b93ad35; }
.diary-tools button:disabled,.diary-attachment > button:disabled { opacity:.55; }
.diary-tools button:focus-visible,.diary-attachment > button:focus-visible { outline:2px solid #447cb6; outline-offset:1px; }
.diary-preview-tool { margin-inline-start:auto; }
.diary-editor-input { width:100%; flex:1; min-height:6rem; }
.diary-editor-preview { min-height:5rem; }
.diary-attachment-list { list-style:none; display:flex; flex-wrap:wrap; gap:8px; padding:0; margin:0; }
.diary-attachment { width:min(100%,260px); min-height:76px; display:grid; grid-template-columns:64px minmax(0,1fr) auto; align-items:center; gap:8px; padding:5px 6px; text-align:start; border:1px solid #7395aa65; border-radius:3px; }
.diary-attachment-open { grid-column:1 / 3; display:grid; grid-template-columns:64px minmax(0,1fr); align-items:center; gap:8px; min-width:0; min-height:0; padding:0; color:inherit; background:none; border:0; text-align:start; cursor:zoom-in; }
.diary-attachment-open:disabled { cursor:default; }
.diary-attachment-open:focus-visible { outline:2px solid #447cb6; outline-offset:1px; }
.diary-attachment-open .diary-private-image { width:64px; height:64px; min-width:0; min-height:0; margin:0; }
.diary-attachment-caption { display:grid; gap:3px; min-width:0; padding:0; font-size:12px; line-height:1.35; }
.diary-attachment-caption b { font-size:12px; font-weight:700; }
.diary-attachment-caption small { overflow:hidden; color:#46627a; font-size:11px; text-overflow:ellipsis; white-space:nowrap; }
.diary-attachment > button:not(.diary-attachment-open) { grid-column:3; align-self:center; min-height:30px; padding:0 8px; font-size:11px; }
.diary-viewer { position:fixed; inset:0; width:min(92vw,1080px); max-width:none; max-height:92dvh; margin:auto; padding:0; color:inherit; background:transparent; border:0; }
.diary-viewer::backdrop { background:#0b1a2dbb; }
.diary-viewer-card { display:grid; gap:10px; place-items:center; max-height:90dvh; padding:14px; overflow:auto; color:#eaf5fb; background:#102b45; border:1px solid #7ea7bd80; border-radius:4px; }
.diary-viewer-card p { max-width:100%; margin:0; overflow-wrap:anywhere; font-size:13px; }
.diary-viewer-card button { min-height:34px; padding:0 18px; color:#102b45; font-weight:650; background:#d8ecf2; border:0; border-radius:3px; cursor:pointer; }
.diary-editor-message { margin:0; font-size:12px; }
.diary-editor-error { color:#9a1b3e; }
</style>
