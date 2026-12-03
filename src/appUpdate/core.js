export const UPDATE_HOST = 'xianshen-drive.duckdns.org'
export const UPDATE_MANIFEST_URL = `https://${UPDATE_HOST}/download/latest.json`
export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

export function isUrlAllowed(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname.toLowerCase() === UPDATE_HOST
  } catch {
    return false
  }
}

export function normalizeManifest(raw) {
  if (!raw || typeof raw !== 'object') return null
  const { versionCode } = raw
  if (!Number.isInteger(versionCode) || versionCode <= 0) return null
  if (typeof raw.versionName !== 'string' || !raw.versionName.trim()) return null
  if (!isUrlAllowed(raw.url)) return null
  const notes = Array.isArray(raw.notes)
    ? raw.notes.filter(note => typeof note === 'string' && note.trim()).map(note => note.trim())
    : []
  return {
    versionCode,
    versionName: raw.versionName.trim(),
    url: raw.url,
    notes,
    publishedAt: typeof raw.publishedAt === 'string' ? raw.publishedAt : '',
  }
}

export function isUpdateAvailable(localCode, manifest) {
  return Boolean(manifest) && Number.isInteger(localCode) && manifest.versionCode > localCode
}

export function shouldCheck(now, lastCheckAt, interval = CHECK_INTERVAL_MS) {
  if (!Number.isFinite(now)) return false
  if (!Number.isFinite(lastCheckAt) || lastCheckAt <= 0) return true
  if (lastCheckAt > now) return true
  return now - lastCheckAt >= interval
}

export function isDismissed(manifest, dismissedCode) {
  return Boolean(manifest) && dismissedCode === manifest.versionCode
}
