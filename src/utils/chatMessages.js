import { normalizeCreatedRecords } from './chatProtocol.js'

/** Local optimistic IDs must never collide with persisted server message IDs. */
export function createClientChatMessageId() {
  const randomId = globalThis.crypto?.randomUUID?.()
  if (randomId) return `client-${randomId}`
  return `client-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

export function normalizeVaultRefs(refs) {
  const seen = new Map()
  for (const r of refs) {
    if (!r) continue
    const vaultItemId = r.vault_item_id ?? r.vaultItemId ?? null
    const displayName = r.display_name || r.displayName || r.original_name || r.originalName
    if (vaultItemId == null && !r.vague) continue
    const key = r.vague ? `vague:${displayName || r.query || ''}` : String(vaultItemId)
    const item = {
      id: key,
      n: r.n ?? null,
      vaultItemId,
      displayName: displayName || '未命名文件',
      category: r.category || null,
      fileType: r.file_type || r.fileType || '',
      sizeBytes: r.size_bytes ?? r.sizeBytes ?? null,
      digestStatus: r.digest_status || r.digestStatus || 'confirmed',
      quote: r.quote || '',
      createdAt: r.created_at || r.createdAt || '',
      deleted: !!r.deleted,
      vague: !!r.vague,
      strength: r.quote ? 'strong' : (r.vague ? 'vague' : 'weak'),
    }
    // 同 vault_item_id 多引用同气泡单卡：强引用优先保留
    const prev = seen.get(key)
    if (!prev || (prev.strength !== 'strong' && item.strength === 'strong')) seen.set(key, item)
  }
  return [...seen.values()]
}

export function normalizeToolsUsed(list) {
  if (!Array.isArray(list)) return []
  return list
    .map((t, i) => {
      if (typeof t === 'string') {
        const idx = t.indexOf(':')
        return idx > -1
          ? { id: `t${i}`, tool: t.slice(0, idx), summary: t.slice(idx + 1) }
          : { id: `t${i}`, tool: t, summary: '' }
      }
      if (t && typeof t === 'object') {
        const row = { id: `t${i}`, tool: t.tool || t.name || '', summary: t.summary || t.result_summary || t.resultSummary || '' }
        if (t.card) row.card = t.card
        if (t.date) row.date = t.date
        return row
      }
      return null
    })
    .filter(Boolean)
}

export function normalizeChatSources(sources) {
  if (!Array.isArray(sources)) return []
  return sources.flatMap(source => {
    const recordId = source?.record_id ?? source?.recordId
    if (!(recordId > 0)) return []
    return [{ n: source.n ?? null, recordId, quote: source.quote || '', date: source.date || '' }]
  })
}

export function normalizeChatEvidence(message) {
  const vaultRefs = message.vault_refs ?? message.vaultRefs
  return {
    sources: normalizeChatSources(message.sources),
    toolsUsed: normalizeToolsUsed(message.tools_used ?? message.toolsUsed),
    vaultRefs: normalizeVaultRefs(Array.isArray(vaultRefs) ? vaultRefs : []),
    createdRecords: normalizeCreatedRecords(message.created_records ?? message.createdRecords),
  }
}

function historyInMessageOrder(messages) {
  // Stored messages have sequential PostgreSQL IDs. Keep the supplied order
  // for legacy histories without a complete set of sequence IDs.
  const entries = messages.map(message => {
    const id = String(message.id ?? '')
    return { message, sequence: /^[1-9]\d*$/.test(id) ? BigInt(id) : null }
  })
  if (entries.some(entry => entry.sequence === null)) return messages
  return entries
    .sort((a, b) => a.sequence < b.sequence ? -1 : a.sequence > b.sequence ? 1 : 0)
    .map(entry => entry.message)
}

export function normalizeChatHistory(messages, nextId) {
  let lastUserMessageId = null
  return historyInMessageOrder(messages || []).map(m => {
    const role = m.role === 'assistant' ? 'ai' : 'user'
    const serverMessageId = m.id == null || String(m.id) === '' ? null : String(m.id)
    const id = serverMessageId || String(nextId())
    if (role === 'user') lastUserMessageId = id
    return {
      id,
      serverMessageId,
      role,
      actionSourceMessage: role === 'ai' ? lastUserMessageId : null,
      content: m.content || '',
      createdAt: m.created_at || m.createdAt || '',
      ...normalizeChatEvidence(m),
      route: null,
      typing: false,
      status: 'completed',
      outcome: null,
      requestId: null,
      runId: role === 'ai' ? m.run_id ?? m.runId ?? null : null,
      retryable: false,
      checkingRun: false,
      thinking: '',
    }
  })
}
