import { createClientChatMessageId, normalizeChatEvidence, normalizeChatHistory } from '@/utils/chatMessages'
import { createChatFrameHandler } from '@/utils/chatFrames'
import { readEventStream } from '@/api/eventStream'
import { ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { getStorage, setStorage, removeStorage as removeAppStorage } from '@/utils/storage'
import { IS_DEMO_PREVIEW } from '@/preview/mode'
import {
  getSessions as apiGetSessions,
  getSession as apiGetSession,
  deleteSession as apiDeleteSession,
  getTodaySession as apiGetTodaySession,
  resolveTodaySession as apiResolveTodaySession,
  getRun as apiGetRun,
  openChatStream as apiOpenChatStream,
} from '@/api/chat'
import { useActionsStore } from '@/stores/actions'
import { useAuthStore } from '@/stores/auth'
import {
  applyTransportError,
  createChatRequest,
  retryChatRequest,
} from '@/utils/chatProtocol'

const FALLBACK_TEXT = '暂时无法回答'

const LAST_SESSION_KEY = 'last_chat_session'

export const useChatStore = defineStore('chat', () => {
  const auth = useAuthStore()
  let accountEpoch = 0
  let historyGeneration = 0

  const messages = ref([])
  // Draft remains session-scoped in memory so presentation changes can swap
  // page composition without persisting potentially sensitive text.
  const draft = ref('')
  const sending = ref(false)

  const sessionId = ref(null)
  const todaySession = ref(null)
  const todaySessionLoaded = ref(false)
  const endedDaySummaries = ref([])
  const daySummary = ref(null)

  const sessions = ref([])
  const sessionsLoading = ref(false)
  const sessionsLoaded = ref(false)

  const activeSessionId = ref(null)

  const historyLoading = ref(false)
  const historyError = ref(false)

  const recovering = ref(false)
  let recoveryTimer = null
  let recoveryToken = 0

  let abortController = null
  let activeAiMessage = null
  let pendingRetry = null

  function stopRecovery() {
    recoveryToken += 1
    if (recoveryTimer) clearTimeout(recoveryTimer)
    recoveryTimer = null
    recovering.value = false
  }

  function maybeStartRecovery(sessionIdToLoad, list) {
    const last = list[list.length - 1]
    if (!last || last.role !== 'user') return
    const ts = Date.parse(String(last.createdAt || '').replace(' ', 'T'))
    if (!Number.isFinite(ts) || Date.now() - ts > 5 * 60 * 1000) return
    stopRecovery()
    const token = recoveryToken
    const assistantCount = list.filter(message => message.role === 'ai').length
    let attempts = 0
    recovering.value = true
    const tick = async () => {
      if (token !== recoveryToken) return
      attempts += 1
      try {
        const res = await apiGetSession(sessionIdToLoad)
        if (token !== recoveryToken) return
        const serverMessages = res.data?.messages || []
        if (serverMessages.filter(message => message.role === 'assistant').length > assistantCount) {
          const loaded = await loadSession(sessionIdToLoad, { recovery: token })
          if (loaded) return
        }
      } catch {
        // 网络抖动继续重试
      }
      if (token !== recoveryToken) return
      if (attempts >= 60) {
        stopRecovery()
        return
      }
      recoveryTimer = setTimeout(tick, 2000)
    }
    recoveryTimer = setTimeout(tick, 2000)
  }

  let hasLocalChatActivity = false

  let restoreInProgress = null

  function readDailyPayload(data) {
    const value = data && typeof data === 'object' ? data : {}
    historyError.value = false
    const session = value.session || value.todaySession || value.today_session || (value.id ? value : null)
    todaySession.value = session?.id ? session : null
    todaySessionLoaded.value = true
    const summaries = value.endedDaySummaries || value.ended_day_summaries || value.summaries
    if (Array.isArray(summaries)) {
      endedDaySummaries.value = summaries
      const actionStore = useActionsStore()
      summaries.flatMap(summary => summary?.actions || []).forEach(action => actionStore.upsert(action))
    }
    return todaySession.value
  }

  async function fetchTodaySession(isCurrent = () => true) {
    const epoch = accountEpoch
    const response = await apiGetTodaySession()
    if (epoch !== accountEpoch || !isCurrent()) return null
    return readDailyPayload(response?.data)
  }

  async function ensureTodaySession(controller) {
    const isCurrent = () => abortController === controller
    let current = await fetchTodaySession(isCurrent)
    if (!isCurrent()) return
    if (!current) {
      const response = await apiResolveTodaySession()
      if (!isCurrent()) return
      current = readDailyPayload(response?.data)
    }
    if (!current?.id) throw new Error('无法建立今日会话')
    if (String(activeSessionId.value || '') !== String(current.id)) {
      const loaded = await loadSession(String(current.id), { submission: controller })
      if (!isCurrent()) return
      if (!loaded) throw new Error('无法读取今日会话')
    }
  }

  async function openTodaySession() {
    const generation = ++historyGeneration
    const isCurrent = () => generation === historyGeneration
    stopRecovery()
    hasLocalChatActivity = true
    if (sending.value) abort()
    historyLoading.value = true
    try {
      const current = await fetchTodaySession(isCurrent)
      if (!isCurrent()) return false
      if (current?.id) return await loadSession(String(current.id), { generation })
      clearMessages()
      return false
    } catch (err) {
      if (!isCurrent()) return false
      console.error('Failed to open today session:', err)
      historyError.value = true
      return false
    } finally {
      if (isCurrent()) historyLoading.value = false
    }
  }

  function discardRetry() {
    if (pendingRetry?.message) pendingRetry.message.retryable = false
    pendingRetry = null
  }

  function pushUser(content) {
    const message = { id: createClientChatMessageId(), role: 'user', content }
    messages.value.push(message)
    return messages.value[messages.value.length - 1]
  }

  function pushAiPlaceholder(route) {
    const msg = {
      id: createClientChatMessageId(), role: 'ai', content: '', thinking: '', route: route || null,
      typing: true, status: null, outcome: null, errorCode: null, errorMessage: '',
      requestId: null, runId: null, retryable: false, checkingRun: false,
      sources: [], toolsUsed: [], vaultRefs: [], createdRecords: [],
    }
    messages.value.push(msg)
    // Return the reactive array entry so streamed updates repaint immediately.
    return messages.value[messages.value.length - 1]
  }

  const handleFrame = createChatFrameHandler({ sessionId, activeSessionId, saveSessionId, fallbackText: FALLBACK_TEXT })

  function beginSend() {
    const controller = new AbortController()
    abortController = controller
    sending.value = true
    stopRecovery()
    historyGeneration += 1
    historyLoading.value = false
    return controller
  }

  function finishSend(controller) {
    if (abortController !== controller) return
    abortController = null
    activeAiMessage = null
    sending.value = false
  }

  /** Return false only when the draft never reached the stream request. */
  async function sendMessage(content, quickAction = null) {
    const text = content.trim()
    if (!text || sending.value) return false
    const controller = beginSend()
    hasLocalChatActivity = true
    try {
      // A turn keeps its original server day even when the stream crosses midnight.
      await ensureTodaySession(controller)
      if (abortController !== controller) return false

      const request = createChatRequest(text, sessionId.value, undefined, quickAction)
      discardRetry()
      const userMsg = pushUser(text)
      const aiMsg = pushAiPlaceholder(null)
      aiMsg.requestId = request.requestId
      aiMsg.actionSourceMessage = userMsg.id
      await runChatRequest(request, controller, aiMsg, userMsg)
      return true
    } catch (err) {
      if (abortController === controller) {
        console.error("Failed to prepare today's chat:", err)
        historyError.value = true
      }
      return false
    } finally {
      finishSend(controller)
    }
  }

  async function retryLastMessage(messageId = null) {
    if (sending.value || !pendingRetry) return false
    if (messageId != null && String(pendingRetry.message.id) !== String(messageId)) return false
    const { request, message } = pendingRetry
    pendingRetry = null
    message.content = ''
    message.thinking = ''
    message.route = null
    message.status = null
    message.outcome = null
    message.errorCode = null
    message.errorMessage = ''
    message.requestId = request.requestId
    message.runId = null
    message.retryable = false
    message.sources = []
    message.toolsUsed = []
    message.vaultRefs = []
    message.createdRecords = []
    message.typing = true
    const controller = beginSend()
    try {
      return await runChatRequest(retryChatRequest(request), controller, message)
    } finally {
      finishSend(controller)
    }
  }

  async function runChatRequest(request, controller, aiMsg, userMsg = null) {
    activeAiMessage = aiMsg
    const cards = useActionsStore()
    const aiIndex = messages.value.indexOf(aiMsg)
    const sourceUserMessage = userMsg || messages.value.slice(0, aiIndex).reverse().find(message => message.role === 'user') || null

    if (IS_DEMO_PREVIEW) {
      await new Promise(resolve => setTimeout(resolve, 650))
      if (controller.signal.aborted) return false
      aiMsg.typing = false
      aiMsg.status = 'completed'
      aiMsg.route = 'reflection'
      aiMsg.content = `这是预览环境中的示例回应。你提到“${request.question.slice(0, 80)}”，可以先把它拆成一件具体的小事，再看看它和最近的节奏、感受有什么联系。演示对话不会发送到 AI 服务，也不会保存。`
      return true
    }

    try {
      const body = await apiOpenChatStream(request, controller.signal)
      if (controller.signal.aborted) return false
      const complete = await readEventStream(body, controller.signal, frame => handleFrame(frame, aiMsg, sourceUserMessage, cards))
      if (complete) return true
    } catch (err) {
      if (!controller.signal.aborted) console.error('Chat stream failed:', err)
    }
    if (!controller.signal.aborted) {
      applyTransportError(aiMsg, FALLBACK_TEXT)
      pendingRetry = { request: retryChatRequest(request), message: aiMsg }
    }
    return false
  }

  async function refreshRun(message) {
    const epoch = accountEpoch
    if (!message?.runId || message.checkingRun) return null
    message.checkingRun = true
    try {
      const response = await apiGetRun(message.runId)
      if (epoch !== accountEpoch) return null
      const run = response?.data
      if (!run) return null
      message.status = run.status || message.status
      message.outcome = run.outcome || null
      message.errorCode = run.error_code ?? run.errorCode ?? null
      if (['completed', 'failed', 'cancelled', 'abandoned'].includes(run.status)) {
        if (pendingRetry?.message === message) discardRetry()
        message.errorMessage = ''
      }
      if (run.assistant) {
        const assistant = run.assistant
        if (assistant.id != null) message.serverMessageId = String(assistant.id)
        if (typeof assistant.content === 'string') message.content = assistant.content
        Object.assign(message, normalizeChatEvidence(assistant))
      }
      message.typing = false
      return run
    } catch (err) {
      if (epoch !== accountEpoch) return null
      console.error('Failed to refresh chat run:', err)
      return null
    } finally {
      message.checkingRun = false
    }
  }

  // ==================== 会话存档（localStorage） ====================

  function getSavedSessionId() {
    const id = getStorage(savedSessionKey())
    return id && typeof id === 'string' && id.trim() ? id.trim() : null
  }

  function saveSessionId(id) {
    if (id) setStorage(savedSessionKey(), id)
    else removeAppStorage(savedSessionKey())
  }

  function clearSavedSessionId() {
    removeAppStorage(savedSessionKey())
  }

  function savedSessionKey() {
    return `${LAST_SESSION_KEY}:${auth.user?.id || 'anonymous'}`
  }

  // ==================== 会话列表 / 历史 / 删除 ====================

  async function fetchSessions() {
    const epoch = accountEpoch
    sessionsLoading.value = true
    try {
      const res = await apiGetSessions()
      if (epoch !== accountEpoch) return
      sessions.value = res.data || []
      sessionsLoaded.value = true
    } catch (err) {
      if (epoch !== accountEpoch) return
      console.error('Failed to fetch sessions:', err)
      sessions.value = []
    } finally {
      if (epoch === accountEpoch) sessionsLoading.value = false
    }
  }

  async function loadSession(id, { preserveLocalState = false, recovery = null, submission = null, generation = ++historyGeneration } = {}) {
    const epoch = accountEpoch
    const isCurrent = () => epoch === accountEpoch && generation === historyGeneration
      && (recovery === null || recovery === recoveryToken)
      && (!submission || submission === abortController)
      && (!preserveLocalState || (!hasLocalChatActivity && !sending.value && messages.value.length === 0))
    if (recovery === null) stopRecovery()
    if (!preserveLocalState && recovery === null && !submission) {
      hasLocalChatActivity = true
      if (sending.value) abort()
    }
    historyLoading.value = true
    historyError.value = false
    try {
      const res = await apiGetSession(id)
      if (!isCurrent()) return false
      const data = res.data
      const cards = useActionsStore()
      const sessionActions = Array.isArray(data?.actions) ? data.actions : await cards.loadForSession(id, { isCurrent }).catch(() => [])
      if (!isCurrent()) return false
      discardRetry()
      sessionActions.forEach(card => cards.upsert(card))
      daySummary.value = data?.daySummary || data?.day_summary || null
      const list = normalizeChatHistory(data?.messages, createClientChatMessageId)
      messages.value = list
      activeSessionId.value = id
      sessionId.value = id
      // 历史会话设为当前会话 → 同步写入存档
      saveSessionId(id)
      if (recovery !== null) stopRecovery()
      else if (!submission) maybeStartRecovery(id, list)
      return true
    } catch (err) {
      if (!isCurrent()) return false
      console.error('Failed to load session:', err)
      historyError.value = true
      // Numeric codes are server rejections; other failures are transport errors.
      return false
    } finally {
      if (epoch === accountEpoch && generation === historyGeneration) historyLoading.value = false
    }
  }

  async function removeSession(id) {
    const epoch = accountEpoch
    try {
      await apiDeleteSession(id)
      if (epoch !== accountEpoch) return false
      sessions.value = sessions.value.filter(s => s.id !== id)
      endedDaySummaries.value = endedDaySummaries.value.filter(summary => String(summary.sourceSessionId || summary.source_session_id || '') !== String(id))
      if (String(todaySession.value?.id || '') === String(id)) todaySession.value = null
      // 删的是当前打开的会话 → 回到新会话空态
      if (activeSessionId.value === id) {
        if (sending.value) abort()
        clearMessages()
      }
      // 删的是存档会话 → 清存档（下次进页不再尝试恢复）
      if (getSavedSessionId() === id) {
        clearSavedSessionId()
      }
      return true
    } catch (err) {
      if (epoch !== accountEpoch) return false
      console.error('Failed to delete session:', err)
      return false
    }
  }

  function newConversation() {
    stopRecovery()
    hasLocalChatActivity = true
    if (sending.value) abort()
    clearMessages()
  }

  function abort() {
    discardRetry()
    if (activeAiMessage) {
      activeAiMessage.typing = false
      activeAiMessage.status = 'cancelled'
      activeAiMessage.retryable = false
    }
    if (abortController) {
      abortController.abort()
      abortController = null
    }
    sending.value = false
    activeAiMessage = null
  }

  // ==================== 进页自动恢复 ====================

  async function restoreLastSession() {
    const epoch = accountEpoch
    // 自动恢复只负责首次填充；已有内存消息/本地操作时不能覆盖当前状态。
    if (hasLocalChatActivity || sending.value || messages.value.length > 0) return false
    if (restoreInProgress) return restoreInProgress

    const generation = ++historyGeneration
    const isCurrent = () => epoch === accountEpoch && generation === historyGeneration
    restoreInProgress = (async () => {
      // The server owns Asia/Shanghai day boundaries. Never auto-restore a
      // yesterday session just because it was the last locally saved one.
      historyLoading.value = true
      try {
        const current = await fetchTodaySession(isCurrent)
        if (!isCurrent()) return false
        if (current?.id) return await loadSession(String(current.id), { preserveLocalState: true, generation })
        if (!sessionsLoaded.value) await fetchSessions()
      } catch (err) {
        if (!isCurrent()) return false
        console.error('Failed to resolve today session:', err)
        historyError.value = true
      } finally {
        if (isCurrent()) historyLoading.value = false
      }
      return false
    })()
    try {
      return await restoreInProgress
    } finally {
      if (epoch === accountEpoch) restoreInProgress = null
    }
  }

  function clearMessages() {
    historyGeneration += 1
    historyLoading.value = false
    stopRecovery()
    hasLocalChatActivity = true
    discardRetry()
    messages.value = []
    sessionId.value = null
    activeSessionId.value = null
    historyError.value = false
    daySummary.value = null
    clearSavedSessionId()
  }

  // Pinia survives route unmounts. Invalidate old work synchronously before the
  // next account can render or resume an awaiting send with its credentials.
  watch([() => auth.user?.id ?? null, () => auth.token], () => {
    accountEpoch += 1
    abort()
    clearMessages()
    draft.value = ''
    todaySession.value = null
    todaySessionLoaded.value = false
    endedDaySummaries.value = []
    sessions.value = []
    sessionsLoaded.value = false
    sessionsLoading.value = false
    historyLoading.value = false
    hasLocalChatActivity = false
    restoreInProgress = null
    useActionsStore().clear()
    removeAppStorage(LAST_SESSION_KEY)
  }, { flush: 'sync' })

  return {
    messages,
    draft,
    sending,
    sessionId,
    todaySession,
    todaySessionLoaded,
    endedDaySummaries,
    daySummary,
    sessions,
    sessionsLoading,
    sessionsLoaded,
    activeSessionId,
    historyLoading,
    historyError,
    recovering,
    sendMessage,
    retryLastMessage,
    refreshRun,
    fetchSessions,
    loadSession,
    removeSession,
    newConversation,
    abort,
    clearMessages,
    restoreLastSession,
    openTodaySession,
    fetchTodaySession,
    getSavedSessionId,
  }
})
