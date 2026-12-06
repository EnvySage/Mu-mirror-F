import assert from 'node:assert/strict'
import test from 'node:test'

import {
  applyChatError,
  applyTransportError,
  createChatRequest,
  normalizeChatDone,
  normalizeChatMeta,
  normalizeCreatedRecords,
  retryChatRequest,
} from '../src/utils/chatProtocol.js'

test('a reconnect reuses one request ID and a new send gets a fresh ID', () => {
  const ids = ['request-one', 'request-two']
  let next = 0
  const first = createChatRequest('  今天完成了记录  ', 'session-a', () => ids[next++])
  const reconnect = retryChatRequest(first)
  const nextSend = createChatRequest('再发一次相同正文', 'session-a', () => ids[next++])

  assert.equal(first.question, '今天完成了记录')
  assert.equal(reconnect.requestId, first.requestId)
  assert.deepEqual(reconnect, first)
  assert.notEqual(nextSend.requestId, first.requestId)
})

test('server failure keeps streamed partial content and stops typing', () => {
  const message = { content: '已经收到的部分正文', typing: true, status: null }

  applyChatError(message, { code: 'AGENT_ERROR', message: '本轮处理失败' })

  assert.equal(message.content, '已经收到的部分正文')
  assert.equal(message.typing, false)
  assert.equal(message.status, 'failed')
  assert.equal(message.errorCode, 'AGENT_ERROR')
})

test('transport failure keeps partial content and makes retry eligible', () => {
  const message = { content: '部分正文', typing: true }

  applyTransportError(message)

  assert.equal(message.content, '部分正文')
  assert.equal(message.typing, false)
  assert.equal(message.retryable, true)
})

test('legacy meta and done payloads tolerate unknown fields', () => {
  const meta = normalizeChatMeta({ sessionId: 'session-a', route: 'hybrid', future: { v: 2 } })
  const sourcedMeta = normalizeChatMeta({ source_message_id: 904 })
  const done = normalizeChatDone({ sessionId: 'session-a', fallback: false, newField: true })
  const uncertain = normalizeChatDone({ status: 'completed', outcome: 'action_unknown', runId: 'run-a' })

  assert.equal(meta.sessionId, 'session-a')
  assert.equal(meta.route, 'hybrid')
  assert.equal(meta.runId, null)
  assert.deepEqual(meta.toolsUsed, [])
  assert.equal(sourcedMeta.sourceMessageId, 904)
  assert.equal(done.status, 'completed')
  assert.equal(done.runId, null)
  assert.deepEqual(done.createdRecords, [])
  assert.equal(uncertain.status, 'completed')
  assert.equal(uncertain.outcome, 'action_unknown')
  assert.equal(uncertain.runId, 'run-a')
})

test('completed replies retain the server assistant ID for source verification', () => {
  assert.equal(normalizeChatDone({ assistantMessageId: 815 }).assistantMessageId, 815)
  assert.equal(normalizeChatDone({ assistant_message_id: 816 }).assistantMessageId, 816)
  assert.equal(normalizeChatDone({}).assistantMessageId, null)
})

test('created-record receipts normalize identically from SSE and history payloads', () => {
  const fromSse = normalizeCreatedRecords([
    { record_id: 31, status: 'record_only', created_at: '2026-10-20 12:30:00' },
  ])
  const fromHistory = normalizeCreatedRecords([
    { recordId: 31, status: 'record_only', createdAt: '2026-10-20 12:30:00' },
  ])
  const done = normalizeChatDone({ created_records: [{ record_id: 31, status: 'record_only' }] })
  const repeatedReceipts = normalizeCreatedRecords([
    { record_id: 31, status: 'record_only' },
    { recordId: 31, status: 'record_only' },
  ])

  assert.deepEqual(fromSse, fromHistory)
  assert.deepEqual(done.createdRecords, [{ recordId: 31, status: 'record_only', createdAt: '' }])
  assert.deepEqual(repeatedReceipts, [{ recordId: 31, status: 'record_only', createdAt: '' }])
  assert.deepEqual(normalizeCreatedRecords([{ status: 'record_only' }, null]), [])
})

test('insecure origins fall back to getRandomValues for request IDs', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto')
  // 模拟 http://IP 直连：没有 randomUUID，只有 getRandomValues
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: {
      getRandomValues(array) {
        for (let index = 0; index < array.length; index += 1) array[index] = index * 17 + 3
        return array
      },
    },
  })
  try {
    const request = createChatRequest('line', 'session-a')
    assert.match(request.requestId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  } finally {
    if (original) Object.defineProperty(globalThis, 'crypto', original)
    else delete globalThis.crypto
  }
})

test('quick action mode travels with the request and its retry', () => {
  const request = createChatRequest('今天跑完步了', 'session-a', () => 'req-1', 'discipline')
  assert.equal(request.quickAction, 'discipline')
  assert.deepEqual(createChatRequest('普通消息', 'session-a', () => 'req-2').quickAction, undefined)
  assert.equal(retryChatRequest(request).quickAction, 'discipline')
})
