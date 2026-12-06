<script setup>
import { Fragment, computed, h } from 'vue'
import DiaryPrivateImage from './DiaryPrivateImage.vue'
import { diaryMarkdown } from '@/utils/diaryMarkdown'

const props = defineProps({
  source: { type: String, default: '' },
  images: Boolean,
  compact: Boolean,
})
const blocks = computed(() => diaryMarkdown(props.source))

function inline(nodes) {
  return nodes.map(node => {
    if (node.type === 'text') return node.text
    if (node.type === 'image') {
      return props.images ? h(DiaryPrivateImage, { key: node.start, imageId: node.id, alt: node.text, zoomable: !props.compact }) : null
    }
    if (node.type === 'link') {
      return props.compact ? node.text : h('a', { href: node.href, target: '_blank', rel: 'noopener noreferrer', onClick: event => event.stopPropagation() }, node.text)
    }
    return h(node.type, node.tokens ? inline(node.tokens) : node.text)
  })
}

function separated(lines, separator) {
  return lines.flatMap((line, index) => index ? [separator(), ...inline(line)] : inline(line))
}

function Content() {
  if (props.compact) return h(Fragment, separated(blocks.value.flatMap(block => block.lines), () => ' '))
  return h(Fragment, blocks.value.map((block, index) => {
    if (['ul', 'ol'].includes(block.type)) return h(block.type, { key: index }, block.lines.map((line, row) => h('li', { key: row }, inline(line))))
    if (block.type === 'pre') return h('pre', { key: index }, h('code', separated(block.lines, () => '\n')))
    return h(block.type, { key: index }, separated(block.lines, () => h('br')))
  }))
}
</script>

<template>
  <span v-if="compact" class="diary-markdown diary-markdown-compact"><Content /></span>
  <div v-else class="diary-markdown"><Content /></div>
</template>

<style scoped>
.diary-markdown { min-width:0; overflow-wrap:anywhere; white-space:normal; }
.diary-markdown:not(.diary-markdown-compact) :deep(p) { white-space:pre-wrap; }
.diary-markdown:not(.diary-markdown-compact) :deep(p),
.diary-markdown :deep(blockquote),.diary-markdown :deep(pre),.diary-markdown :deep(ol),.diary-markdown :deep(ul) { margin:.55em 0; }
.diary-markdown :deep(h1),.diary-markdown :deep(h2),.diary-markdown :deep(h3),.diary-markdown :deep(h4),.diary-markdown :deep(h5),.diary-markdown :deep(h6) { margin:.8em 0 .25em; line-height:1.35; font-size:1.18em; }
.diary-markdown :deep(ol),.diary-markdown :deep(ul) { padding-inline-start:1.6em; }
.diary-markdown :deep(ol) { list-style:decimal; }
.diary-markdown :deep(ul) { list-style:disc; }
.diary-markdown :deep(blockquote) { border-inline-start:2px solid #6d99ad; padding-inline-start:.8em; }
.diary-markdown :deep(pre) { white-space:pre-wrap; }
.diary-markdown :deep(code) { padding:.05em .25em; background:#6d99ad23; font-family:var(--font-mono); }
.diary-markdown :deep(a) { color:inherit; text-underline-offset:.18em; text-decoration:underline; }
</style>
