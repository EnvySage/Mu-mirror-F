import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { clampPetPosition, createPetDrag } from '@/utils/aiUsage'
import { createPetFlight, createPetPress, petChargeTier } from '@/utils/petPlay'
import { createPetSound } from '@/utils/petSound'

export function usePetPlay({ position, viewport, disabled, owner, footprint, persist, onCharge, onProtest, onCatch, onDrop, onLand, onCancel }) {
  const phase = ref('idle'), charge = ref(0), impacts = ref(0)
  const impactCue = ref(null), impactPulse = ref(0), releaseHeat = ref(0)
  const busy = computed(() => ['charging', 'flying','caught'].includes(phase.value))
  const sound = createPetSound()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0, press = null, drag = null, capture = null, pointerId = null, suppressUntil = 0, lastTone = 0, generation = 0, impactSerial = 0, impactTimer, chargeTier = -1
  function releaseCapture() {
    if (capture?.hasPointerCapture(pointerId)) capture.releasePointerCapture(pointerId)
    capture = null; pointerId = null
  }
  function stopMotion() {
    generation++; cancelAnimationFrame(frame); frame = 0
    press?.cancel(); press = null; drag = null
    releaseCapture(); sound.silence()
    clearTimeout(impactTimer); impactCue.value = null; impactPulse.value = 0
  }
  function cancel(notify = true) {
    const wasMoving = ['flying','caught'].includes(phase.value)
    stopMotion()
    if(wasMoving) position.value = clampPetPosition(position.value,viewport.value)
    phase.value = 'idle'; charge.value = 0; impacts.value = 0
    suppressUntil = performance.now() + 150
    if(notify !== false) onCancel?.()
  }
  function land() {
    phase.value = 'idle'; charge.value = 0
    clearTimeout(impactTimer); impactCue.value = null; impactPulse.value = 0
    persist({ ...position.value }); onLand?.()
  }
  function launch(now) {
    const token = ++generation
    releaseHeat.value = charge.value
    phase.value = 'flying'; charge.value = 0; press = null; drag = null
    suppressUntil = now + 500; releaseCapture(); sound.silence(); sound.play('launch')
    const flight = createPetFlight(position.value, viewport.value, Math.random, footprint?.())
    if (reduced.matches) {
      // Reduced-motion users keep the surprise, without a full-screen tumble.
      position.value = flight.target; land(); return
    }
    let clockOffset = 0, contactIndex = 0
    const tick = time => {
      if(token !== generation || phase.value !== 'flying') return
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
      if (sample.impacts > impacts.value) {
        const strength = Math.max(.12,Math.min(1,sample.speed/3400))
        const box = footprint?.() || {left:0,top:0,right:132,bottom:132}
        const side = contact.axes.includes('x') ? contact.position.x <= 0 ? 'left':'right' : contact.position.y <= 0 ? 'top':'bottom'
        impactCue.value = {id:++impactSerial,strength,axes:contact.axes,side,at:elapsed,
          x:Math.max(14,Math.min(viewport.value.width-14,side==='left'?14:side==='right'?viewport.value.width-14:sample.position.x+(box.left+box.right)/2)),
          y:Math.max(14,Math.min(viewport.value.height-14,side==='top'?14:side==='bottom'?viewport.value.height-14:sample.position.y+(box.top+box.bottom)/2))}
        clearTimeout(impactTimer); impactTimer = setTimeout(()=>{impactCue.value=null;impactPulse.value=0},280)
        sound.play('bounce',strength)
      }
      const age = impactCue.value ? elapsed-impactCue.value.at : 1000
      impactPulse.value = age>0 && age<140 ? Math.sin(age/140*Math.PI)*impactCue.value.strength : 0
      impacts.value = sample.impacts
      if (sample.finished) { frame = 0; land() }
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }
  function pointerDown(event) {
    if (event.button !== 0 || event.isPrimary === false || disabled.value) return
    if(phase.value === 'flying') {
      stopMotion(); phase.value = 'caught'; charge.value = 0
      drag = createPetDrag(position.value,{x:event.clientX,y:event.clientY})
      capture = event.currentTarget; pointerId = event.pointerId; capture.setPointerCapture(pointerId)
      suppressUntil = performance.now()+600; sound.unlock(); sound.play('catch'); onCatch?.(); return
    }
    if(busy.value) return
    cancel(false); suppressUntil = 0; sound.unlock(); chargeTier = -1
    const token = generation
    const pointer = { x: event.clientX, y: event.clientY }, start = performance.now()
    press = createPetPress(pointer, start); drag = createPetDrag(position.value, pointer)
    phase.value = 'pressing'; lastTone = start
    capture = event.currentTarget; pointerId = event.pointerId; capture.setPointerCapture(pointerId)
    const tick = now => {
      if (!press || token !== generation) return
      const sample = press.sample(now)
      if (sample.progress > 0) {
        if (phase.value !== 'charging') { phase.value = 'charging'; onCharge?.() }
        charge.value = sample.progress
        const tier = petChargeTier(sample.progress)
        if(tier !== chargeTier) { chargeTier = tier; onProtest?.(tier) }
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
      if(phase.value === 'caught') { position.value = next.position; event.preventDefault(); return }
      cancelAnimationFrame(frame); frame = 0; sound.silence()
      position.value = next.position; charge.value = 0; phase.value = 'dragging'
      onCancel?.(); event.preventDefault()
    }
  }
  function pointerEnd(event) {
    if(phase.value === 'caught' && event.pointerId === pointerId) {
      if(event.type==='pointercancel') {cancel();return}
      drag = null; releaseCapture(); phase.value='idle'
      position.value=clampPetPosition(position.value,viewport.value); persist({...position.value})
      suppressUntil=performance.now()+600; onDrop?.(); return
    }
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
  function escape(event) { if (event.key === 'Escape') cancel() }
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
    : phase.value === 'flying' ? impactPulse.value ? `scale(${impactCue.value?.axes.includes('x')?1-.16*impactPulse.value:1},${impactCue.value?.axes.includes('y')?1-.16*impactPulse.value:1})` : 'none' : undefined }))
  return reactive({ phase, charge, busy, impacts, impactCue, releaseHeat, shapeStyle, pointerDown, pointerMove, pointerEnd, tap, cancel })
}
