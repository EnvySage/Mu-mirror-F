// Short, quiet rubber squeaks, generated on-device after a user gesture.
export function rubberTone(context, kind = 'tap', progress = 0) {
  const level = Math.max(0, Math.min(1, progress))
  const duration = kind === 'launch' ? .38 : kind === 'charge' ? .085 : kind === 'bounce' ? .09+.09*level : .18
  const frequency = kind === 'charge' ? 170 + level * 1800 : kind === 'launch' ? 1050 : kind === 'bounce' ? 270+level*360 : kind === 'catch' ? 320 : 560
  const oscillator = context.createOscillator(), envelope = context.createGain()
  const now = context.currentTime
  oscillator.type = 'sine'
  oscillator.frequency.setValueAtTime(frequency, now)
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(55, frequency * .27), now + duration * .65)
  oscillator.frequency.exponentialRampToValueAtTime(frequency * .55, now + duration)
  envelope.gain.setValueAtTime(0, now)
  envelope.gain.linearRampToValueAtTime(kind === 'launch' ? .09 : kind === 'bounce' ? .018+.045*level : .055, now + .006)
  envelope.gain.exponentialRampToValueAtTime(.0001, now + duration)
  oscillator.connect(envelope); envelope.connect(context.destination)
  oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect() }
  oscillator.start(now); oscillator.stop(now + duration + .01)
  return oscillator
}

export function createPetSound() {
  let context = null
  const nodes = new Set()
  function unlock() {
    try {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Audio) return
      context ||= new Audio()
      if (context.state === 'suspended') context.resume().catch(() => {})
    } catch { /* Unsupported or denied audio leaves the visual game usable. */ }
  }
  function play(kind, progress) {
    if (!context || context.state !== 'running') return
    try {
      const node = rubberTone(context, kind, progress)
      nodes.add(node); node.addEventListener('ended', () => nodes.delete(node), { once: true })
    } catch { /* Audio devices can disappear while the page is open. */ }
  }
  function silence() { for (const node of nodes) { try { node.stop() } catch {} } nodes.clear() }
  function dispose() { silence(); context?.close().catch(() => {}); context = null }
  return { unlock, play, silence, dispose }
}
