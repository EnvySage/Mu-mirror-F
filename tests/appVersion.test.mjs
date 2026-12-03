import test from 'node:test'
import assert from 'node:assert/strict'
import { parseGradleVersion } from '../build/appVersion.js'

test('parses versionCode and versionName from build.gradle', () => {
  const parsed = parseGradleVersion('versionCode 10\n        versionName "1.0.9"')
  assert.deepEqual(parsed, { versionCode: 10, versionName: '1.0.9' })
})

test('rejects a build.gradle without both fields', () => {
  assert.throws(() => parseGradleVersion('versionCode 10'))
  assert.throws(() => parseGradleVersion('versionName "1.0.9"'))
})
