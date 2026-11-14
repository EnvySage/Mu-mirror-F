import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { createPetDrag } from '@/utils/aiUsage'
import { createPetFlight, createPetPress } from '@/utils/petPlay'
import { createPetSound } from '@/utils/petSound'

export function usePetPlay({ position, viewport, disabled, owner, footprint, persist, onCharge, onLand, onCancel }) {
  const phase = ref('idle'), charge = ref(0), impacts = ref(0)
  const busy = computed(() => ['charging', 'flying'].includes(phase.value))
  const sound = createPetSound()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0, press = null, drag = null, capture = null, pointerId = null, suppressUntil = 0, lastTone = 0
  function releaseCapture() {
    if (capture?.hasPointerCapture(pointerId)) capture.releasePointerCapture(pointerId)
    capture = null; pointerId = null
  }
  function cancel() {
    cancelAnimationFrame(frame); frame = 0
    press?.cancel(); press = null; drag = null
    releaseCapture(); sound.silence()
    phase.value = 'idle'; charge.value = 0; impacts.value = 0
    suppressUntil = performance.now() + 150
    onCancel?.()
  }
  function land() {
    phase.value = 'idle'; charge.value = 0
    persist({ ...position.value }); onLand?.()
  }
  function launch(now) {
    phase.value = 'flying'; charge.value = 0; press = null; drag = null
    suppressUntil = now + 500; releaseCapture(); sound.silence(); sound.play('launch')
    const flight = createPetFlight(position.value, viewport.value, Math.random, footprint?.())
    if (reduced.matches) {
      // Reduced-motion users keep the surprise, without a full-screen tumble.
      position.value = flight.target; land(); return
    }
    let clockOffset = 0, contactIndex = 0
    const tick = time => {
      let elapsed = time - now - clockOffset
      const contact = flight.contacts[contactIndex]
      // Render an exact edge contact for a frame even when RAF skips over its
      // timestamp. Reflect on the following frame; never play a mid-air impact.
      if (contact && elapsed >= contact.time) {
        clockOffset += elapsed - contact.time
        elapsed = contact.time
        contactIndex++
      }
      const sample = flight.sample(elapsed)
      if (contact && elapsed === contact.time) sample.position = contact.position
      position.value = sample.position
      if (sample.impacts > impacts.value) sound.play('bounce')
      impacts.value = sample.impacts
      if (sample.finished) { frame = 0; land() }
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }
  function pointerDown(event) {
    if (event.button !== 0 || event.isPrimary === false || disabled.value || busy.value) return
    cancel(); suppressUntil = 0; sound.unlock()
    const pointer = { x: event.clientX, y: event.clientY }, start = performance.now()
    press = createPetPress(pointer, start); drag = createPetDrag(position.value, pointer)
    phase.value = 'pressing'; lastTone = start
    capture = event.currentTarget; pointerId = event.pointerId; capture.setPointerCapture(pointerId)
    const tick = now => {
      if (!press) return
      const sample = press.sample(now)
      if (sample.progress > 0) {
        if (phase.value !== 'charging') { phase.value = 'charging'; onCharge?.() }
        charge.value = sample.progress
        if (now - lastTone >= 175 - 120 * sample.soundLevel) { sound.play('charge', sample.soundLevel); lastTone = now }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }
  function pointerMove(event) {
    if (!drag || event.pointerId !== pointerId) return
    press?.move({ x: event.clientX, y: event.clientY })
    const next = drag.move({ x: event.clientX, y: event.clientY }, viewport.value)
    if (next.moved) {
      cancelAnimationFrame(frame); frame = 0; sound.silence()
      position.value = next.position; charge.value = 0; phase.value = 'dragging'
      onCancel?.(); event.preventDefault()
    }
  }
  function pointerEnd(event) {
    if (!press || event.pointerId !== pointerId) return
    if (event.type === 'pointercancel') { cancel(); return }
    // Sample the release too, so throttled RAF never turns a hold into a tap.
    press.sample(performance.now())
    const intent = press.end()
    if (intent.launch) { cancelAnimationFrame(frame); launch(performance.now()); return }
    const click = intent.click
    const moved = drag && !drag.finish().click
    cancelAnimationFrame(frame); frame = 0; press = null; drag = null
    releaseCapture(); charge.value = 0; phase.value = 'idle'
    if (!click) { suppressUntil = performance.now() + 500; sound.silence(); onCancel?.() }
    if (moved) persist({ ...position.value })
  }
  function tap() {
    if (disabled.value || busy.value || performance.now() < suppressUntil) return false
    sound.unlock(); sound.play('tap'); return true
  }
  function escape(event) { if (event.key === 'Escape' && phase.value !== 'idle') cancel() }
  watch(disabled, next => { if (next) cancel() }, { flush: 'sync' })
  watch(owner, cancel, { flush: 'sync' })
  window.addEventListener('blur', cancel)
  window.addEventListener('keydown', escape)
  reduced.addEventListener('change', cancel)
  onBeforeUnmount(() => {
    cancel(); sound.dispose()
    window.removeEventListener('blur', cancel); window.removeEventListener('keydown', escape)
    reduced.removeEventListener('change', cancel)
  })
  const shapeStyle = computed(() => ({ transform: phase.value === 'charging'
    ? `scale(${1 + charge.value * (reduced.matches ? .06 : .18)},${1 - charge.value * (reduced.matches ? .15 : .76)})`
    : phase.value === 'flying' ? 'none' : undefined }))
  return reactive({ phase, charge, busy, impacts, shapeStyle, pointerDown, pointerMove, pointerEnd, tap, cancel })
}
