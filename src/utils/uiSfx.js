import { ref } from 'vue'
import { createUiSfxUrls } from './uiSfxCues.js'

const STORAGE_KEY = 'mirror.ui-sfx'
const POOL_SIZE = 2
const RATE_LIMIT_MS = 42

function readStoredEnabled() {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY) !== 'off'
  } catch {
    return true
  }
}

export const uiSfxEnabled = ref(readStoredEnabled())

let pools = null
let preparation = null
let unlocked = false
let lastPlayedAt = 0
let lastCue = ''

function isReducedMotion() {
  try {
    return typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

function getPool(name) {
  if (pools?.[name]) return pools[name]
  return null
}

/** Preloads lightweight WAV audio element pools on idle without blocking main thread input. */
export function prepareUiSfx() {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return Promise.resolve(null)
  preparation ||= Promise.resolve().then(() => {
    const urls = createUiSfxUrls()
    const nextPools = {}
    for (const [name, src] of Object.entries(urls)) {
      nextPools[name] = {
        cursor: 0,
        items: Array.from({ length: POOL_SIZE }, () => {
          const audio = new Audio(src)
          audio.preload = 'auto'
          audio.volume = 0.65
          audio.load?.()
          return audio
        }),
      }
    }
    pools = nextPools
    return pools
  }).catch(() => null)
  return preparation
}

/** Unlocks UI SFX playback after the first trusted user gesture. */
export function unlockUiSfx(event) {
  if (!event?.isTrusted) return
  unlocked = true
  if (!pools) prepareUiSfx()
}

/** Persists and toggles user preference for tactile UI audio cues. */
export function setUiSfxEnabled(enabled) {
  const next = Boolean(enabled)
  uiSfxEnabled.value = next
  try {
    localStorage?.setItem(STORAGE_KEY, next ? 'on' : 'off')
  } catch {
    // Ignore storage denial in restricted browser contexts.
  }
  if (!next) stopUiSfx()
  else {
    unlocked = true
    playUiSfx('confirm', { force: true })
  }
}

export function stopUiSfx() {
  for (const pool of Object.values(pools || {})) {
    for (const audio of pool.items) {
      audio.pause()
      try { audio.currentTime = 0 } catch { /* Ignore metadata load timing. */ }
    }
  }
}

/** Plays a named P3R UI tactile cue while preventing rapid overlap/clipping. */
export function playUiSfx(cue = 'select', { force = false } = {}) {
  if (!uiSfxEnabled.value || isReducedMotion()) return false
  if (!unlocked && !force) return false
  if (typeof document !== 'undefined' && document.hidden) return false

  const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
  if (!force && now - lastPlayedAt < RATE_LIMIT_MS && lastCue === cue) return false
  lastPlayedAt = now
  lastCue = cue

  const trigger = () => {
    const pool = getPool(cue)
    if (!pool) return
    const audio = pool.items[pool.cursor % pool.items.length]
    pool.cursor += 1
    try {
      audio.pause()
      audio.currentTime = 0
      audio.play()?.catch(() => {})
    } catch {
      // Never block UI interactions on blocked autoplay or missing audio devices.
    }
  }

  if (pools) trigger()
  else prepareUiSfx().then(() => { if (uiSfxEnabled.value) trigger() })
  return true
}

/** Pure DOM-semantic classifier mapping clicked controls to tactile UI SFX cue names. */
export function classifyUiSfxTarget(target) {
  if (!target || typeof target.closest !== 'function') return null
  if (target.closest('[data-sfx="none"], [aria-disabled="true"], :disabled')) return null
  const explicit = target.closest('[data-sfx]')?.getAttribute?.('data-sfx')
  if (explicit) return explicit

  const control = target.closest('button, a[href], summary, [role="button"], [role="tab"], [role="switch"], .record-card')
  if (!control) return null

  if (control.matches('.music-disclosure, .music-icon, .music-track')) return null
  if (control.matches('.pet, .pet-hit, [data-pet-control]')) return null

  if (control.getAttribute?.('role') === 'switch' || control.classList?.contains('toggle')) {
    const active = control.getAttribute?.('aria-checked') === 'true' || control.classList?.contains('on')
    return active ? 'confirm' : 'toggleOff'
  }
  if (control.matches('.nav-row, .nav-item, .gallery-halls a, .record-filters button, .ledger-sections button, .settings-index a, .tab, [role="tab"]')) {
    return 'nav'
  }
  if (control.matches('.sidebar-write, .record-capture, .ledger-main-action, .chat-send.enabled, .btn-save, .p3-button:not(.secondary)')) {
    return 'confirm'
  }
  if (control.matches('.mobile-record-summary, .record-overview-toggle, .history-btn, .sidebar-fab, .growth-star-trigger, .filter-toggle, .flight-open')) {
    return 'open'
  }
  if (control.matches('.modal-close, .sidebar-drawer-close, .sessions-close')) {
    return 'close'
  }
  return 'select'
}

/** Attaches global delegated pointerdown-unlock + click-feedback listeners to a root element. */
export function installUiSfxDelegate(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.addEventListener !== 'function') return () => {}

  const onPointer = event => unlockUiSfx(event)
  const onKey = event => unlockUiSfx(event)
  const onClick = event => {
    if (!event?.isTrusted) return
    unlockUiSfx(event)
    const target = event.target
    if (target?.closest?.('[role="switch"], .toggle, input[type="checkbox"]')) {
      queueMicrotask(() => {
        const cue = classifyUiSfxTarget(target)
        if (cue) playUiSfx(cue)
      })
      return
    }
    const cue = classifyUiSfxTarget(target)
    if (cue) playUiSfx(cue)
  }
  const onVisibility = () => {
    if (typeof document !== 'undefined' && document.hidden) stopUiSfx()
  }

  root.addEventListener('pointerdown', onPointer, { capture: true, passive: true })
  root.addEventListener('keydown', onKey, { capture: true, passive: true })
  root.addEventListener('click', onClick, { capture: true, passive: true })
  document?.addEventListener?.('visibilitychange', onVisibility)

  if (typeof window !== 'undefined') {
    if ('requestIdleCallback' in window) window.requestIdleCallback(() => prepareUiSfx(), { timeout: 900 })
    else window.setTimeout(() => prepareUiSfx(), 0)
  }

  return () => {
    root.removeEventListener('pointerdown', onPointer, { capture: true })
    root.removeEventListener('keydown', onKey, { capture: true })
    root.removeEventListener('click', onClick, { capture: true })
    document?.removeEventListener?.('visibilitychange', onVisibility)
    stopUiSfx()
  }
}
