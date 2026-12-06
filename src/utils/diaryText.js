import { diaryMarkdownText } from './diaryMarkdown.js'

const sentenceBoundaries = new Intl.Segmenter('zh', { granularity: 'sentence' })
const previewLimit = 130

function diaryPreviewBody(record) {
  const confirmed = String(record.status || '').toLowerCase() === 'done'
    ? (record.chunks || []).map(chunk => chunk.segment?.trim()).filter(Boolean).join('\n')
    : ''
  return (confirmed || record.content || '').trim()
}

export function diaryPreviewMarkdown(record) {
  const raw = diaryPreviewBody(record)
  const plain = diaryMarkdownText(raw)
  return plain.length <= previewLimit ? raw : diaryPreview(record)
}

export function diaryPreview(record) {
  const body = diaryMarkdownText(diaryPreviewBody(record))
  if (body.length <= previewLimit) return body

  const { segment: sentence } = sentenceBoundaries.segment(body).containing(0)
  if (sentence.trim().length <= previewLimit) return sentence.trim()
  return Array.from(body).slice(0, previewLimit - 1).join('').trimEnd() + '…'
}

export function lightEditOptions(segment, originalText) {
  const polished = segment?.polishedText?.trim()
  if (typeof originalText !== 'string' || !polished || polished === originalText.trim()) return null
  return {
    original: originalText,
    polished,
    canAdopt: segment.text === originalText,
    canRestore: segment.text === polished,
  }
}

export function replaceDiarySegmentText(draft, index, text) {
  const segments = draft.segments.map((segment, position) => position === index ? { ...segment, text } : segment)
  return { ...draft, segments, finalContent: segments.map(segment => segment.text).join('\n') }
}

export function mergeDiarySegments(draft, first) {
  const [left, right] = draft.segments.slice(first, first + 2)
  if (first < 0 || !right) return draft
  const joined = {
    draftId: left.draftId,
    text: [left.text, right.text].filter(Boolean).join('\n'),
    memoryEnabled: left.memoryEnabled === true && right.memoryEnabled === true,
    embeddingEnabled: left.embeddingEnabled !== false && right.embeddingEnabled !== false,
  }
  const segments = [...draft.segments.slice(0, first), joined, ...draft.segments.slice(first + 2)]
  return { ...draft, segments, finalContent: segments.map(segment => segment.text).join('\n') }
}
