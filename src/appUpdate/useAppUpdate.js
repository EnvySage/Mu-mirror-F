import { onBeforeUnmount, onMounted, ref } from 'vue'
import {
  UPDATE_MANIFEST_URL,
  isDismissed, isUpdateAvailable, normalizeManifest, shouldCheck,
} from './core'

const LAST_CHECK_KEY = 'mirror.appUpdate.lastCheckAt'
const DISMISSED_KEY = 'mirror.appUpdate.dismissedVersionCode'

function isNative() {
  return Boolean(globalThis.window?.Capacitor?.isNativePlatform?.())
}

export function useAppUpdate() {
  const pending = ref(null)
  let running = false

  async function check() {
    if (running || !isNative()) return
    running = true
    try {
      const storage = globalThis.localStorage
      const now = Date.now()
      const lastCheckAt = Number(storage.getItem(LAST_CHECK_KEY))
      if (!shouldCheck(now, lastCheckAt)) return
      const response = await fetch(UPDATE_MANIFEST_URL, {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) return
      const manifest = normalizeManifest(await response.json())
      storage.setItem(LAST_CHECK_KEY, String(now))
      if (!manifest || !isUpdateAvailable(__APP_VERSION_CODE__, manifest)) return
      if (isDismissed(manifest, Number(storage.getItem(DISMISSED_KEY)))) return
      pending.value = manifest
    } catch (error) {
      console.warn('[app-update] check failed', error)
    } finally {
      running = false
    }
  }

  function dismiss() {
    if (pending.value) {
      globalThis.localStorage.setItem(DISMISSED_KEY, String(pending.value.versionCode))
    }
    pending.value = null
  }

  function onVisibility() {
    if (!globalThis.document?.hidden) check()
  }

  onMounted(() => {
    check()
    globalThis.document?.addEventListener('visibilitychange', onVisibility)
  })
  onBeforeUnmount(() => {
    globalThis.document?.removeEventListener('visibilitychange', onVisibility)
  })

  return { pending, dismiss }
}
