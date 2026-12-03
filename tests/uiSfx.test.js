import test from 'node:test'
import assert from 'node:assert/strict'
import { createUiSfxUrls } from '../src/utils/uiSfxCues.js'
import { classifyUiSfxTarget } from '../src/utils/uiSfx.js'

test('all Persona UI SFX cues are cached valid mono PCM WAV buffers with clean tails', () => {
  const cues = createUiSfxUrls()
  assert.equal(cues, createUiSfxUrls())
  for (const name of ['nav', 'select', 'open', 'close', 'confirm', 'toggleOff']) {
    const url = cues[name]
    assert.ok(url?.startsWith('data:audio/wav;base64,'), `${name} missing data URL`)
    const bytes = Buffer.from(url.split(',')[1], 'base64')
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF')
    assert.equal(bytes.toString('ascii', 8, 12), 'WAVE')
    assert.equal(bytes.readUInt16LE(22), 1)
    assert.equal(bytes.readUInt32LE(24), 22050)
    assert.equal(bytes.readUInt16LE(34), 16)
    const sampleCount = (bytes.length - 44) / 2
    const samples = Array.from({ length: sampleCount }, (_, i) => bytes.readInt16LE(44 + i * 2))
    assert.ok(samples.some(n => Math.abs(n) > 180), `${name} must contain audible waveform`)
    assert.ok(samples.every(n => Math.abs(n) < 16000), `${name} must maintain comfortable headroom`)
    assert.ok(Math.max(...samples.slice(-60).map(Math.abs)) < 50, `${name} must decay cleanly to zero`)
  }
})

function mockTarget(classes = [], attrs = {}) {
  const el = {
    attributes: attrs,
    classList: { contains: c => classes.includes(c) },
    getAttribute(k) { return this.attributes[k] ?? null },
    matches(selector) {
      return selector.split(',').some(part => {
        const s = part.trim()
        if (s.startsWith('.')) return classes.includes(s.slice(1).split('.')[0])
        if (s.startsWith('[role="')) {
          const role = s.match(/role="([^"]+)"/)?.[1]
          return attrs.role === role
        }
        return false
      })
    },
    closest(selector) {
      if (selector.includes('[data-sfx="none"]') && attrs['data-sfx'] === 'none') return el
      if (selector.includes('[data-sfx]') && attrs['data-sfx']) return el
      if (selector.includes('button') || selector.includes('.toggle')) return el
      return null
    },
  }
  return el
}

test('classifyUiSfxTarget maps semantic controls to distinct tactile cues and excludes music player', () => {
  assert.equal(classifyUiSfxTarget(mockTarget(['nav-row'])), 'nav')
  assert.equal(classifyUiSfxTarget(mockTarget(['sidebar-write'])), 'confirm')
  assert.equal(classifyUiSfxTarget(mockTarget(['music-icon'])), null)
  assert.equal(classifyUiSfxTarget(mockTarget(['toggle', 'on'], { role: 'switch', 'aria-checked': 'true' })), 'confirm')
  assert.equal(classifyUiSfxTarget(mockTarget(['toggle'], { role: 'switch', 'aria-checked': 'false' })), 'toggleOff')
  assert.equal(classifyUiSfxTarget(mockTarget(['custom'], { 'data-sfx': 'none' })), null)
})
