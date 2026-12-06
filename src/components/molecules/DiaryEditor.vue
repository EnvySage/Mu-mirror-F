<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { uploadDiaryImage } from '@/api/vault'
import { prepareDiaryImage } from '@/utils/diaryImageEncoding'
import { DIARY_IMAGE_LIMIT, diaryImageIssue, diaryImageTokens, formatDiaryImage } from '@/utils/diaryMarkdown'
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
  persistImages: { type: Function, default: undefined },
})
const emit = defineEmits(['update:modelValue', 'busy'])
const area = ref(null)
const picker = ref(null)
const preview = ref(false)
const status = ref('')
const error = ref('')
let controller
let disposed = false
const images = computed(() => diaryImageTokens(props.modelValue))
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
defineExpose({ focus })

function selectText() {
  return { start: area.value?.selectionStart ?? props.modelValue.length, end: area.value?.selectionEnd ?? props.modelValue.length }
}
function format(selection) {
  const { start, end } = selectText()
  const content = props.modelValue
  const chosen = content.slice(start, end) || selection.hint
  const formatted = selection.linePrefix
    ? (start && content[start - 1] !== '\n' ? '\n' : '') + chosen.split('\n').map(line => selection.linePrefix + line).join('\n')
    : selection.prefix + chosen + selection.suffix
  const next = content.slice(0, start) + formatted + content.slice(end)
  if (next.length > props.maxLength) { error.value = '日记已达到字数上限'; return }
  error.value = ''
  emit('update:modelValue', next)
  void focus().then(() => area.value?.setSelectionRange(start, start + formatted.length))
}

async function changeImages(next, changes) {
  const problem = changes.added && diaryImageIssue(next)
  if (problem) throw new Error(problem)
  if (next.length > props.maxLength) throw new Error('图片标记加入后超过日记字数上限，请先精简正文')
  if (props.persistImages) await props.persistImages(next, changes)
  if (!disposed && !props.imageOnly) {
    emit('update:modelValue', next)
    await nextTick()
  }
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
  insertion = images.value.find(image => image.start < insertion && insertion < image.end)?.end ?? insertion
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
      const token = formatDiaryImage(id, file.name)
      const content = props.modelValue
      const before = content.slice(0, insertion)
      const after = content.slice(insertion)
      const prefix = before && !before.endsWith('\n') ? '\n' : ''
      const suffix = after && !after.startsWith('\n') ? '\n' : ''
      await changeImages(before + prefix + token + suffix + after, { added: id })
      await nextTick()
      insertion += prefix.length + token.length + suffix.length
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
    await changeImages(props.modelValue.slice(0, start) + props.modelValue.slice(end), { removed: image.id })
  } catch (failure) {
    error.value = failure.message || '图片未能移除，请重试'
  } finally {
    status.value = ''
  }
}
</script>

<template>
  <div class="diary-editor" :aria-busy="busy">
    <div class="diary-tools" role="group" :aria-label="imageOnly ? '原始输入图片' : '日记编辑工具'">
      <template v-if="!imageOnly">
        <button v-for="tool in formats" :key="tool.label" type="button" :title="tool.label" :aria-label="tool.label" :disabled="blocked || preview" @pointerdown.prevent @click="format(tool)">{{ tool.symbol }}</button>
      </template>
      <button type="button" :disabled="blocked" @click="pick">插入图片</button>
      <button v-if="!imageOnly" type="button" class="diary-preview-tool" :aria-pressed="preview" :disabled="blocked" @click="preview ? focus() : preview = true">{{ preview ? '继续编辑' : '预览' }}</button>
      <input ref="picker" type="file" accept="image/*" multiple hidden @change="addSelected">
    </div>
    <DiaryMarkdown v-if="preview || imageOnly" class="diary-editor-preview" :source="modelValue" images />
    <textarea v-else ref="area" :class="['diary-editor-input', textareaClass]" :value="modelValue" :aria-label="ariaLabel" :aria-describedby="describedBy || undefined" :placeholder="placeholder" :maxlength="maxLength" :disabled="blocked" @input="emit('update:modelValue', $event.target.value)" @paste="onPaste" />
    <ul v-if="images.length" class="diary-attachment-list" aria-label="日记图片">
      <li v-for="(image, index) in images" :key="image.id + ':' + index" class="diary-attachment">
        <DiaryPrivateImage :image-id="image.id" :alt="image.text" thumbnail />
        <button type="button" :aria-label="'移除图片 ' + (image.text || image.id)" :disabled="blocked" @click="remove(image)">移除</button>
      </li>
    </ul>
    <p v-if="status" class="diary-editor-message" role="status">{{ status }}</p>
    <p v-if="error || issue" class="diary-editor-message diary-editor-error" role="alert">{{ error || issue }}</p>
  </div>
</template>

<style scoped>
.diary-editor { display:flex; flex:1; min-width:0; flex-direction:column; gap:6px; }
.diary-tools { display:flex; flex-wrap:wrap; align-items:center; gap:4px; padding-block:3px 5px; border-bottom:1px solid #7294a760; }
.diary-tools button,.diary-attachment button { color:inherit; min-width:34px; min-height:36px; padding:0 8px; line-height:1.3; font-size:12px; font-weight:650; background:#6b93ad18; border:1px solid transparent; border-radius:3px; }
.diary-tools button:hover:not(:disabled),.diary-tools button[aria-pressed=true] { background:#6b93ad35; }
.diary-tools button:disabled,.diary-attachment button:disabled { opacity:.55; }
.diary-tools button:focus-visible,.diary-attachment button:focus-visible { outline:2px solid #447cb6; outline-offset:1px; }
.diary-preview-tool { margin-inline-start:auto; }
.diary-editor-input { width:100%; flex:1; min-height:6rem; }
.diary-editor-preview { min-height:5rem; }
.diary-attachment-list { list-style:none; display:flex; flex-wrap:wrap; gap:7px; padding:0; margin:0; }
.diary-attachment { width:64px; height:88px; display:grid; grid-template-rows:55px 1fr; overflow:hidden; text-align:center; border:1px solid #7395aa65; border-radius:3px; }
.diary-attachment button { min-height:30px; }
.diary-editor-message { margin:0; font-size:12px; }
.diary-editor-error { color:#9a1b3e; }
</style>
