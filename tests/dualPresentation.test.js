import test from 'node:test'
import assert from 'node:assert/strict'
import { resolvePresentationMode, resolveTogglePreference } from '../src/utils/presentation.js'

test('automatic mode uses the documented 900px boundary', () => {
  assert.equal(resolvePresentationMode('auto', 899), 'mobile')
  assert.equal(resolvePresentationMode('auto', 900), 'desktop')
})

test('a saved manual presentation overrides viewport width', () => {
  assert.equal(resolvePresentationMode('desktop', 390), 'desktop')
  assert.equal(resolvePresentationMode('mobile', 1440), 'mobile')
})

test('unknown preferences safely fall back to automatic selection', () => {
  assert.equal(resolvePresentationMode('other', 390), 'mobile')
  assert.equal(resolvePresentationMode(null, 1440), 'desktop')
})

test('toggling back to natural viewport mode restores auto so live resize works', () => {
  assert.equal(resolveTogglePreference('desktop', 1440), 'mobile')
  assert.equal(resolveTogglePreference('mobile', 1440), 'auto')
  assert.equal(resolveTogglePreference('mobile', 390), 'desktop')
  assert.equal(resolveTogglePreference('desktop', 390), 'auto')
})
