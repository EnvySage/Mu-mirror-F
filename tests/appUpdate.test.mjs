import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeManifest, isUpdateAvailable, isUrlAllowed, shouldCheck, isDismissed, CHECK_INTERVAL_MS } from '../src/appUpdate/core.js'

const valid = {
  versionCode: 11,
  versionName: '1.0.10',
  url: 'https://xianshen-drive.duckdns.org/download/mirror-1.0.10-abcdef.apk',
  notes: ['a', 2, ' b '],
  publishedAt: '2026-12-03T10:00:00Z',
}

test('normalizes a valid manifest and keeps only string notes', () => {
  assert.deepEqual(normalizeManifest(valid), {
    versionCode: 11,
    versionName: '1.0.10',
    url: valid.url,
    notes: ['a', 'b'],
    publishedAt: '2026-12-03T10:00:00Z',
  })
})

test('rejects malformed manifests', () => {
  assert.equal(normalizeManifest(null), null)
  assert.equal(normalizeManifest({ ...valid, versionCode: '11' }), null)
  assert.equal(normalizeManifest({ ...valid, versionCode: 0 }), null)
  assert.equal(normalizeManifest({ ...valid, versionName: '' }), null)
  assert.equal(normalizeManifest({ ...valid, url: 'http://xianshen-drive.duckdns.org/a.apk' }), null)
  assert.equal(normalizeManifest({ ...valid, url: 'https://evil.example/a.apk' }), null)
  assert.equal(normalizeManifest({ ...valid, url: 'https://xianshen-drive.duckdns.org@evil.example/a.apk' }), null)
})

test('compares local and remote versionCode', () => {
  const manifest = normalizeManifest(valid)
  assert.equal(isUpdateAvailable(10, manifest), true)
  assert.equal(isUpdateAvailable(11, manifest), false)
  assert.equal(isUpdateAvailable(12, manifest), false)
  assert.equal(isUpdateAvailable(10, null), false)
})

test('allows only https on the configured host', () => {
  assert.equal(isUrlAllowed(valid.url), true)
  assert.equal(isUrlAllowed('https://xianshen-drive.duckdns.org/'), true)
  assert.equal(isUrlAllowed('https://XIANSHEN-DRIVE.DUCKDNS.ORG/a.apk'), true)
  assert.equal(isUrlAllowed('http://xianshen-drive.duckdns.org/a.apk'), false)
  assert.equal(isUrlAllowed('https://evil.example/a.apk'), false)
  assert.equal(isUrlAllowed('not a url'), false)
})

test('throttles checks for six hours and recovers from a future timestamp', () => {
  const now = 1_000_000_000_000
  assert.equal(shouldCheck(now, 0), true)
  assert.equal(shouldCheck(now, now - CHECK_INTERVAL_MS + 1), false)
  assert.equal(shouldCheck(now, now - CHECK_INTERVAL_MS), true)
  assert.equal(shouldCheck(now, now + 60_000), true)
  assert.equal(shouldCheck(now, Number.NaN), true)
})

test('dismissal only suppresses the same version', () => {
  const manifest = normalizeManifest(valid)
  assert.equal(isDismissed(manifest, 11), true)
  assert.equal(isDismissed(manifest, 10), false)
  assert.equal(isDismissed(null, 11), false)
})
