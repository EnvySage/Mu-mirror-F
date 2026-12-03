import test from 'node:test'
import assert from 'node:assert/strict'
import { diaryPreview, lightEditOptions, replaceDiarySegmentText } from '../src/utils/diaryText.js'

test('short diary preview uses the writer’s words instead of the first summary', () => {
  assert.equal(diaryPreview({
    status: 'done',
    content: '昨晚差点不去了，但最后还是出了门。',
    chunks: [{ segment: '昨晚差点不去了，但最后还是出了门。', metadata: { summary: '出去散心' } }],
  }), '昨晚差点不去了，但最后还是出了门。')
})

test('long reviewed diary prefers a complete sentence from the confirmed text', () => {
  const opening = '妈妈没有提前说她不回来吃饭。'
  assert.equal(diaryPreview({
    status: 'done',
    content: '保存的原始输入',
    chunks: [{ segment: opening + '晚些时候我还是去练琴了。'.repeat(20) }],
  }), opening)
})

test('only saved, processing and failed records preview the original input', () => {
  for (const status of ['record_only', 'processing', 'failed']) {
    assert.equal(diaryPreview({ status, content: '我原来的话。', chunks: [{ segment: '生成的内容。' }] }), '我原来的话。')
  }
})

test('accepting and undoing a light edit preserve both memory flags and neighbouring paragraphs', () => {
  const original = '妈没说她不回来吃饭。'
  const polished = '妈没提前说她不回来吃饭。'
  const draft = { finalContent: original + '\n我最后还是去练琴了。', segments: [
    { text: original, polishedText: polished, memoryEnabled: false, embeddingEnabled: false, todoEnabled: true },
    { text: '我最后还是去练琴了。', memoryEnabled: true, embeddingEnabled: true },
  ] }
  const next = replaceDiarySegmentText(draft, 0, polished)
  assert.deepEqual(next.segments[0], { ...draft.segments[0], text: polished })
  assert.deepEqual(next.segments[1], draft.segments[1])
  assert.equal(next.finalContent, polished + '\n我最后还是去练琴了。')
  assert.deepEqual(replaceDiarySegmentText(next, 0, original), draft)
  assert.equal(lightEditOptions(draft.segments[0], original).canAdopt, true)
  assert.equal(lightEditOptions(next.segments[0], original).canRestore, true)
  assert.equal(lightEditOptions({ ...next.segments[0], text: '我手动改好了。' }, original).canAdopt, false)
  assert.equal(lightEditOptions({ text: original }, original), null)
})
