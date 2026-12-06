import { normalizeChatMeta, normalizeChatDone, applyChatError } from './chatProtocol.js'
import { normalizeVaultRefs, normalizeToolsUsed, normalizeChatSources } from './chatMessages.js'

const RUN_STATUSES = ['completed', 'failed', 'cancelled', 'abandoned', 'running', 'cancel_requested']

function parseData(raw) {
try {
  return JSON.parse(raw)
} catch {
  return null
}
}

export function createChatFrameHandler({ sessionId, activeSessionId, saveSessionId, fallbackText }) {
return function handleFrame(frame, aiMsg, userMsg, cards) {
  let event = 'message'
  const dataLines = []
  for (const line of frame.split('\n')) {
    if (line.startsWith('event:')) {
      event = line.slice(6).trim()
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).replace(/^ /, ''))
    }
  }
  if (!dataLines.length) return false
  const payload = parseData(dataLines.join('\n'))

  switch (event) {
    case 'meta':
      if (payload) {
        const meta = normalizeChatMeta(payload)
        aiMsg.route = meta.route || aiMsg.route
        aiMsg.runId = meta.runId || aiMsg.runId
        aiMsg.requestId = meta.requestId || aiMsg.requestId
        if (meta.toolsUsed.length) aiMsg.toolsUsed = normalizeToolsUsed(meta.toolsUsed)
        if (meta.sessionId) {
          sessionId.value = meta.sessionId
          activeSessionId.value = meta.sessionId
          saveSessionId(meta.sessionId)
        }
        const sourceMessageId = meta.sourceMessageId
        if (sourceMessageId != null) {
          if (userMsg) userMsg.serverMessageId = String(sourceMessageId)
          aiMsg.actionSourceMessage = String(sourceMessageId)
        }
      }
      break
    case 'thinking':
      // Deliberately discard raw reasoning; the UI exposes only brief action states.
      break
    case 'delta':
      if (payload && typeof payload.content === 'string') {
        aiMsg.typing = false
        aiMsg.content += payload.content
      }
      break
    case 'sources':
      if (Array.isArray(payload)) aiMsg.sources = normalizeChatSources(payload)
      break
    case 'vault_refs':
      if (Array.isArray(payload)) aiMsg.vaultRefs = normalizeVaultRefs(payload)
      break
    case 'action_proposal':
    case 'action_status':
      if (payload) cards.upsert(payload)
      break
    case 'done': {
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) break
      const done = normalizeChatDone(payload)
      // Legacy responses may only identify the persisted assistant message.
      if (payload.status === undefined ? done.assistantMessageId == null : !RUN_STATUSES.includes(payload.status)) break
      if (done.assistantMessageId != null) aiMsg.serverMessageId = String(done.assistantMessageId)
      aiMsg.typing = false
      aiMsg.status = done.status
      aiMsg.outcome = done.outcome
      aiMsg.errorCode = done.errorCode ?? aiMsg.errorCode
      aiMsg.runId = done.runId || aiMsg.runId
      aiMsg.requestId = done.requestId || aiMsg.requestId
      aiMsg.route = done.route || aiMsg.route
      aiMsg.createdRecords = done.createdRecords
      if (Array.isArray(payload.tools_used)) aiMsg.toolsUsed = normalizeToolsUsed(payload.tools_used)
      if (done.sessionId) {
        sessionId.value = done.sessionId
        activeSessionId.value = done.sessionId
        saveSessionId(done.sessionId)
      }
      if (['failed', 'cancelled', 'abandoned'].includes(done.status) && !aiMsg.content) {
        aiMsg.content = done.status === 'cancelled' ? '本轮请求已取消' : fallbackText
      }
      return true
    }
    case 'error':
      if (payload?.code === 'RUN_IN_PROGRESS') {
        aiMsg.typing = false
        aiMsg.status = 'running'
        aiMsg.runId = payload.runId ?? payload.run_id ?? aiMsg.runId
      } else if (payload) {
        applyChatError(aiMsg, payload, fallbackText)
      }
      break
    default:
      break
  }
  return false
}
}
