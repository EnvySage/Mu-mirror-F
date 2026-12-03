import test from 'node:test'
import assert from 'node:assert/strict'
import {
  canEditRecordWorkflow,
  recordWorkflowState,
  recordWorkflowNotice,
  mergeRecordSuggestionUpdate,
  rejectStaleRecordAction,
} from '../src/utils/recordWorkflow.js'

function card(preparationStatus, suggestionStatus, state = 'PENDING', version = 5) {
  return { id: 'diary', kind: 'record.create', state, version, payload: {
    recordDraft: { mode: 'AI_ASSISTED', indexPolicyVersion: 1, preparationStatus, suggestionStatus, finalContent: '改好了', segments: [{text: '改好了', embeddingEnabled: false}] },
  } }
}

test('正文就绪后建议仍可继续轮询，但可以打开、保存；失败也保留编辑入口', () => {
  for (const suggestions of ['PENDING', 'FAILED', 'READY', 'NONE']) {
    const proposal = card('READY', suggestions)
    assert.equal(canEditRecordWorkflow(proposal), true)
    assert.equal(recordWorkflowState(proposal).key, 'review')
    assert.equal(Boolean(recordWorkflowState(proposal).moving), suggestions === 'PENDING')
  }
  assert.equal(canEditRecordWorkflow(card('RUNNING', 'NONE')), false)
  assert.equal(canEditRecordWorkflow(card('SAVE_ONLY', 'NONE')), true)
})

test('只提示当前可追踪事项的状态变化，技术错误落在安全文案', () => {
  const pending = card('READY', 'PENDING')
  const failed = card('READY', 'FAILED')
  failed.payload.recordDraft.suggestionError = '内部地址和凭证, do not display'
  assert.equal(recordWorkflowNotice(null, failed), null)
  assert.match(recordWorkflowNotice(pending, failed).message, /仍可.*保存/)
  assert.doesNotMatch(recordWorkflowNotice(pending, failed).message, /凭证/)
  assert.equal(recordWorkflowNotice(failed, failed), null)
  assert.match(recordWorkflowNotice(card('RUNNING', 'NONE'), card('SAVE_ONLY', 'NONE')).message, /仅保存/)
  assert.equal(recordWorkflowNotice(pending, card('READY', 'FAILED', 'CANCELLED')), null)
})

test('旧轮询不能覆盖终态或同一版本的建议终态', () => {
  const pending = card('READY', 'PENDING')
  assert.equal(rejectStaleRecordAction(card('READY', 'READY'), pending), true)
  assert.equal(rejectStaleRecordAction(card('READY', 'NONE', 'CANCELLED'), pending), true)
  assert.equal(rejectStaleRecordAction(card('READY', 'NONE', 'EXECUTING'), pending), true)
  assert.equal(rejectStaleRecordAction(card('READY', 'FAILED'), card('READY', 'PENDING', 'PENDING', 6)), false)
})

test('建议到达只补充建议字段，编辑中保留用户快照和明确选择', () => {
  const original = card('READY', 'PENDING').payload.recordDraft
  const local = { ...original, growthSuggestions: [{ dimensionId: 'growth', points: 4 }], todoResolutions: [{ id: 'kept' }] }
  const incoming = {
    ...original,
    suggestionStatus: 'READY',
    finalContent: '旧网络响应',
    suggestedGrowth: [{ dimensionId: 'growth', points: 2 }],
    suggestedAxesVersion: 7,
    todoSuggestions: [{ id: 'new' }],
  }
  assert.deepEqual(mergeRecordSuggestionUpdate(local, incoming, true), local)
  const updated = mergeRecordSuggestionUpdate(local, incoming, false)
  assert.equal(updated.finalContent, '改好了')
  assert.deepEqual(updated.growthSuggestions, local.growthSuggestions)
  assert.deepEqual(updated.todoResolutions, local.todoResolutions)
  assert.deepEqual(updated.suggestedGrowth, incoming.suggestedGrowth)
  assert.deepEqual(updated.todoSuggestions, incoming.todoSuggestions)
  assert.equal(updated.suggestionStatus, 'READY')
})
