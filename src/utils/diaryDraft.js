export const DIARY_MAX_LENGTH = 2000

function parseDraft(encoded) {
  if (!encoded) return null
  try {
    const data = JSON.parse(encoded)
    if (typeof data.text !== 'string' || !data.text.trim() || data.text.length > DIARY_MAX_LENGTH) return null
    return {
      text: data.text,
      mode: data.mode === 'AI_ASSISTED' ? 'AI_ASSISTED' : 'ONLY_SAVE',
      prepareKey: typeof data.prepareKey === 'string' && data.prepareKey.length <= 240 ? data.prepareKey : null,
    }
  } catch {
    return null
  }
}

export function diaryDraftSession(owner, storage) {
  const key = owner ? 'mirror_diary_draft_v1:' + encodeURIComponent(String(owner)) : null
  let observed = null
  let readSucceeded = false

  function load() {
    if (key) {
      try {
        observed = (storage ?? globalThis.localStorage).getItem(key)
        readSucceeded = true
        return { draft: parseDraft(observed), status: 'saved' }
      } catch {
        readSucceeded = false
      }
    }
    return { draft: null, status: 'unavailable' }
  }

  function commit(draft, replace = false) {
    if (!key) return 'unavailable'
    try {
      const target = storage ?? globalThis.localStorage
      if (!readSucceeded) return 'unavailable'
      if (!replace && target.getItem(key) !== observed) return 'conflict'
      const encoded = draft?.text.trim() ? JSON.stringify(draft) : null
      if (encoded === null) target.removeItem(key)
      else target.setItem(key, encoded)
      observed = encoded
      return 'saved'
    } catch {
      return 'unavailable'
    }
  }

  return { load, commit }
}
