
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canEditRecordWorkflow, mergeRecordSuggestionUpdate, rejectStaleRecordAction, recordWorkflowNotice } from '../src/utils/recordWorkflow.js'
import * as diaryText from '../src/utils/diaryText.js'

const make = (preparationStatus, suggestionStatus, version = 2, state = 'PENDING') =>
  ({ kind: 'record.create', state, version, preparationStatus: preparationStatus === 'SAVE_ONLY' ? 'READY' : preparationStatus,
     payload: { recordDraft: { preparationStatus, suggestionStatus } } })

test('合并第二、三段保留第一段和文字顺序，并沿用更严格的授权', () => {
  const draft = { rawContent: '原始输入', segments: [
    { text: '试了相机。', draftId: 'a', memoryEnabled: true },
    { text: '午饭吃晚了。', draftId: 'b', memoryEnabled: true, title: '旧标题' },
    { text: '所以多练了一会琴。', draftId: 'c', memoryEnabled: false, embeddingEnabled: false },
  ] }
  const merged = diaryText.mergeDiarySegments(draft, 1)
  assert.deepEqual(merged.segments.map(s => s.text), ['试了相机。', '午饭吃晚了。\n所以多练了一会琴。'])
  assert.equal(merged.rawContent, draft.rawContent)
  assert.equal(merged.finalContent, '试了相机。\n午饭吃晚了。\n所以多练了一会琴。')
  assert.equal(merged.segments[1].memoryEnabled, false)
  assert.equal(merged.segments[1].embeddingEnabled, false)
  assert.equal(merged.segments[1].title, undefined)
  assert.equal(diaryText.mergeDiarySegments(merged, 1), merged)
})

test('过时的整理回执无法覆盖同一候选的新一轮分析', () => {
  const running = make('RUNNING', '', 3)
  const previous = make('READY', 'READY', 2)
  assert.ok(rejectStaleRecordAction(running, previous))
  assert.equal(rejectStaleRecordAction(previous, running), false)
})

test('正文就绪不再等待附加建议，建议失败有一次提醒', () => {
  const pending = make('READY', 'PENDING')
  const failed = make('READY', 'FAILED')
  assert.ok(canEditRecordWorkflow(pending))
  assert.ok(canEditRecordWorkflow(failed))
  assert.equal(recordWorkflowNotice(pending, failed).kind, 'warning')
  assert.equal(recordWorkflowNotice(failed, failed), null)
  assert.equal(recordWorkflowNotice(null, failed), null)
  assert.ok(rejectStaleRecordAction(failed, pending))
  assert.ok(rejectStaleRecordAction(make('READY', 'READY', 3, 'CANCELLED'), pending))
})
test('仅保存兜底也可确认，正文和旧建议不会盖掉用户输入', () => {
  const running = make('RUNNING', '', 1)
  const fallback = make('SAVE_ONLY', '')
  assert.ok(canEditRecordWorkflow(fallback))
  assert.match(recordWorkflowNotice(running, fallback).message, /重新整理/)
  const local = { finalContent: '编辑后', growthSuggestions: [{ points: 2 }] }
  const remote = { finalContent: '旧正文', suggestionStatus: 'READY', suggestedGrowth: [{ points: 4 }] }
  assert.strictEqual(mergeRecordSuggestionUpdate(local, remote, true), local)
  const merged = mergeRecordSuggestionUpdate(local, remote, false)
  assert.equal(merged.finalContent, '编辑后')
  assert.equal(merged.growthSuggestions[0].points, 2)
  assert.equal(merged.suggestedGrowth[0].points, 4)
})
