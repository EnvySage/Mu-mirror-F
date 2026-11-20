import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { reactive, ref, watch } from 'vue'
import { createPinia, defineStore, disposePinia, setActivePinia } from 'pinia'
import * as messages from '../src/utils/chatMessages.js'
import * as protocol from '../src/utils/chatProtocol.js'
import { createChatFrameHandler } from '../src/utils/chatFrames.js'
import { readEventStream } from '../src/api/eventStream.js'

const source = (await readFile(new URL('../src/stores/chat.js', import.meta.url), 'utf8'))
  .replace(/^import[\s\S]*?from ['"][^'"]+['"]\r?\n/gm, '')
  .replace('export const useChatStore', 'const useChatStore')
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
const history = (id, content) => ({ data: { id, messages: [{ id: 1, role: 'user', content }], actions: [] } })

function fixture(api = {}, fetch = async () => { throw new Error('unexpected stream') }) {
  const pinia = createPinia(); setActivePinia(pinia)
  const auth = reactive({ user: { id: 'account-a' }, token: 'token-a' })
  const saved = new Map()
  const cards = { clear() {}, upsert() {}, loadForSession: async () => [] }
  const bindings = {
    ...messages, ...protocol, createChatFrameHandler, readEventStream, ref, watch, defineStore,
    useAuthStore: () => auth, useActionsStore: () => cards, IS_DEMO_PREVIEW: false,
    getStorage: key => saved.get(key) || null, setStorage: (key, value) => saved.set(key, value),
    removeAppStorage: key => saved.delete(key),
    apiOpenChatStream: async (request, signal) => (await fetch('/api/mirror/chat', { body: JSON.stringify(request), signal })).body,
    apiGetSessions: async () => ({ data: [] }), apiGetSession: async id => history(id, id),
    apiDeleteSession: async () => ({}), apiGetTodaySession: async () => ({ data: { session: { id: auth.user.id } } }),
    apiResolveTodaySession: async () => { throw new Error('unexpected create') }, apiGetRun: async () => ({}),
    ...api,
  }
  const store = Function(...Object.keys(bindings), `${source}; return useChatStore`)(...Object.values(bindings))()
  return { store, auth, saved, dispose() { store.abort(); disposePinia(pinia) } }
}

test('logout synchronously clears messages, draft, session list and daily state; next account restores automatically', async () => {
  const f = fixture()
  try {
    await f.store.loadSession('account-a')
    f.store.draft = 'private unsent draft'
    f.store.sessions = [{ id: 'account-a' }]
    f.store.sessionsLoaded = true
    f.store.endedDaySummaries = [{ id: 'private-summary' }]
    f.auth.user = null
    assert.deepEqual(f.store.messages, [])
    assert.equal(f.store.draft, '')
    assert.equal(f.store.activeSessionId, null)
    assert.deepEqual(f.store.sessions, [])
    assert.deepEqual(f.store.endedDaySummaries, [])
    f.auth.user = { id: 'account-b' }
    await f.store.restoreLastSession()
    assert.equal(f.store.messages[0].content, 'account-b')
  } finally { f.dispose() }
})

test('late history from a previous account cannot replace the next account messages', async () => {
  const old = deferred()
  const f = fixture({ apiGetSession: id => id === 'old' ? old.promise : Promise.resolve(history(id, 'new account')) })
  try {
    const pending = f.store.loadSession('old')
    f.auth.user = { id: 'account-b' }
    await f.store.loadSession('new')
    old.resolve(history('old', 'private old message')); await pending
    assert.equal(f.store.messages[0].content, 'new account')
    assert.equal(f.store.activeSessionId, 'new')
  } finally { f.dispose() }
})

test('late session list and today response cannot refill another account or clear its loading flag', async () => {
  const oldList = deferred(), newList = deferred(), today = deferred()
  let calls = 0
  const f = fixture({ apiGetSessions: () => (++calls === 1 ? oldList.promise : newList.promise), apiGetTodaySession: () => today.promise })
  try {
    const listA = f.store.fetchSessions(), dailyA = f.store.fetchTodaySession()
    f.auth.user = { id: 'account-b' }
    const listB = f.store.fetchSessions()
    oldList.resolve({ data: [{ id: 'private-session' }] })
    today.resolve({ data: { session: { id: 'private-today' }, endedDaySummaries: [{ id: 'private-summary' }] } })
    await Promise.all([listA, dailyA])
    assert.deepEqual(f.store.sessions, [])
    assert.equal(f.store.todaySession, null)
    assert.deepEqual(f.store.endedDaySummaries, [])
    assert.equal(f.store.sessionsLoading, true)
    newList.resolve({ data: [{ id: 'new-session' }] }); await listB
    assert.equal(f.store.sessions[0].id, 'new-session')
  } finally { f.dispose() }
})

test('switching accounts while resolving a send never sends the old draft with new credentials', async () => {
  const today = deferred(); let requests = 0
  const f = fixture({ apiGetTodaySession: () => today.promise }, async () => { requests++; throw new Error('must not send') })
  try {
    const send = f.store.sendMessage('private draft')
    f.auth.user = { id: 'account-b' }
    today.resolve({ data: { session: { id: 'old-session' } } }); await send
    assert.equal(requests, 0)
    assert.deepEqual(f.store.messages, [])
  } finally { f.dispose() }
})

test('queued stream frames are ignored after logout even when the transport completes a pending read', async () => {
  const chunk = deferred(), reading = deferred(); let signal
  const f = fixture({}, async (_url, options) => {
    signal = options.signal
    return { body: { getReader: () => ({ read: () => { reading.resolve(); return chunk.promise }, releaseLock() {} }) } }
  })
  try {
    const send = f.store.sendMessage('hello'); await reading.promise
    f.auth.user = null
    assert.equal(signal.aborted, true)
    chunk.resolve({ done: false, value: new TextEncoder().encode('event: meta\ndata: {"sessionId":"old-stream"}\n\n') })
    await send
    assert.equal(f.store.activeSessionId, null)
    assert.equal(f.store.sending, false)
    assert.deepEqual(f.store.messages, [])
  } finally { chunk.resolve({ done: true }); f.dispose() }
})

test('same-account page revisit preserves current messages and unsent draft', async () => {
  const f = fixture()
  try {
    await f.store.loadSession('account-a'); f.store.draft = 'keep this'
    f.auth.user = { id: 'account-a', username: 'updated display name' }
    await f.store.restoreLastSession()
    assert.equal(f.store.messages[0].content, 'account-a')
    assert.equal(f.store.draft, 'keep this')
  } finally { f.dispose() }
})

test('credential removal clears chat even before the account object is removed', async () => {
  const f = fixture()
  try {
    await f.store.loadSession('account-a'); f.store.draft = 'private draft'
    f.auth.token = ''
    assert.deepEqual(f.store.messages, [])
    assert.equal(f.store.draft, '')
    assert.equal(f.store.todaySessionLoaded, false)
  } finally { f.dispose() }
})

test('saved session markers are scoped to the current account', async () => {
  const f = fixture()
  try {
    await f.store.loadSession('a-session')
    assert.equal(f.saved.get('last_chat_session:account-a'), 'a-session')
    f.auth.user = { id: 'account-b' }
    assert.equal(f.store.getSavedSessionId(), null)
    await f.store.loadSession('b-session')
    assert.equal(f.store.getSavedSessionId(), 'b-session')
    assert.equal(f.saved.get('last_chat_session:account-a'), 'a-session')
  } finally { f.dispose() }
})

test('late automatic restore cannot clear the next accounts restoration guard', async () => {
  const first = deferred(), second = deferred(); let calls = 0
  const f = fixture({ apiGetTodaySession: () => (++calls === 1 ? first.promise : second.promise) })
  try {
    const old = f.store.restoreLastSession()
    f.auth.user = { id: 'account-b' }
    const current = f.store.restoreLastSession()
    first.resolve({ data: { session: { id: 'old-session' } } }); await old
    assert.equal(f.store.historyLoading, true)
    const repeated = f.store.restoreLastSession()
    assert.equal(calls, 2)
    second.resolve({ data: { session: { id: 'new-session' } } }); await Promise.all([current, repeated])
    assert.equal(f.store.messages[0].content, 'new-session')
  } finally { f.dispose() }
})

test('the first send holds the lock while loading today’s history', async () => {
  const ready = deferred(), detail = deferred(), posted = []
  const f = fixture({ apiGetSession: () => { ready.resolve(); return detail.promise } }, async (_url, options) => {
    posted.push(JSON.parse(options.body).question)
    return new Response('event: done\ndata: {"status":"completed"}\n\n')
  })
  try {
    const first = f.store.sendMessage('第一条')
    await ready.promise
    assert.equal(f.store.sending, true)
    await f.store.sendMessage('第二条')
    detail.resolve(history('account-a', '历史'))
    await first
    assert.deepEqual(posted, ['第一条'])
  } finally { detail.resolve(history('account-a', '')); f.dispose() }
})

test('only the last selected session can update the visible history', async () => {
  const earlier = deferred()
  const f = fixture({ apiGetSession: id => id === 'earlier' ? earlier.promise : Promise.resolve(history(id, '最新会话')) })
  try {
    const pending = f.store.loadSession('earlier')
    await f.store.loadSession('latest')
    earlier.resolve(history('earlier', '旧会话'))
    assert.equal(await pending, false)
    assert.equal(f.store.activeSessionId, 'latest')
    assert.equal(f.store.messages[0].content, '最新会话')
  } finally { f.dispose() }
})

test('deleting the active conversation invalidates its unfinished stream', async () => {
  const reading = deferred(), chunk = deferred()
  let signal
  const f = fixture({}, async (_url, options) => {
    signal = options.signal
    return { body: { getReader: () => ({ read: () => { reading.resolve(); return chunk.promise }, releaseLock() {} }) } }
  })
  try {
    const send = f.store.sendMessage('正在回答的问题')
    await reading.promise
    await f.store.removeSession('account-a')
    assert.equal(signal.aborted, true)
    chunk.resolve({ done: true })
    await send
    assert.equal(f.store.activeSessionId, null)
    assert.deepEqual(f.store.messages, [])
  } finally { chunk.resolve({ done: true }); f.dispose() }
})

test('a transmitted turn stays in the transcript and retries with its original request id', async () => {
  const requests = []
  const f = fixture({}, async (_url, options) => {
    requests.push(JSON.parse(options.body))
    const delta = 'event: delta\ndata: {"content":"回答"}\n\n'
    return new Response(requests.length === 1 ? delta : `${delta}event: done\ndata: {"status":"completed"}`)
  })
  try {
    assert.equal(await f.store.sendMessage('问题'), true)
    const reply = f.store.messages.at(-1)
    assert.equal(reply.status, 'transport_error')
    assert.equal(reply.content, '回答')
    await f.store.retryLastMessage(reply.id)
    assert.deepEqual(requests[0], requests[1])
    assert.equal(f.store.messages.at(-1).status, 'completed')
  } finally { f.dispose() }
})

test('a stream accepts mixed line endings and Chinese split across byte chunks', async () => {
  const encoder = new TextEncoder()
  const bytes = encoder.encode('event: delta\r\ndata: {"content":"中文"}\r\n\r\nevent: done\rdata: {"status":"completed"}\n\r')
  const f = fixture({}, async () => new Response(new ReadableStream({ start(controller) {
    for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
    controller.close()
  } })))
  try {
    await f.store.sendMessage('问题')
    assert.equal(f.store.messages.at(-1).content, '中文')
    assert.equal(f.store.messages.at(-1).status, 'completed')
  } finally { f.dispose() }
})
