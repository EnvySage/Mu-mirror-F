const SAMPLE_RATE = 22050
let cachedUrls

/** Mixes a smoothly enveloped sine or triangle tone into the mono PCM buffer. */
function tone(samples, start, frequency, end, length, volume, triangle = false) {
  const from = Math.round(start * SAMPLE_RATE)
  const count = Math.round(length * SAMPLE_RATE)
  const ratio = Math.max(0.05, end / frequency)
  const sweep = Math.log(ratio)
  for (let i = 0; i < count && from + i < samples.length; i++) {
    const time = i / SAMPLE_RATE
    const cycles = Math.abs(sweep) < 1e-4
      ? frequency * time
      : (frequency * length / sweep) * (Math.exp((sweep * time) / length) - 1)
    const wave = triangle ? 1 - 4 * Math.abs((cycles + 0.25) % 1 - 0.5) : Math.sin(cycles * Math.PI * 2)
    const attack = 0.0035
    const env = time < attack
      ? 0.0001 * (volume / 0.0001) ** (time / attack)
      : volume * (0.0001 / volume) ** ((time - attack) / Math.max(0.001, length - attack))
    const tailFade = count - i < 48 ? (count - i) / 48 : 1
    samples[from + i] += wave * env * tailFade
  }
}

/** Mixes a brief high-passed air tick for crisp mechanical/glass articulation. */
function crispTick(samples, length, volume, cutoffHz) {
  let seed = 4827
  let previous = 0
  let high = 0
  const alpha = 1 / (1 + (2 * Math.PI * cutoffHz) / SAMPLE_RATE)
  const count = Math.min(samples.length, Math.round(length * SAMPLE_RATE))
  for (let i = 0; i < count; i++) {
    seed = (seed * 16807) % 2147483647
    const next = seed / 1073741824 - 1
    high = alpha * (high + next - previous)
    previous = next
    const fade = (0.0001 / volume) ** (i / Math.max(1, count))
    samples[i] += high * volume * fade
  }
}

function encodeWavDataUrl(samples) {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)
  const text = (offset, value) => {
    for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i)
  }
  text(0, 'RIFF')
  view.setUint32(4, bytes.length - 8, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, SAMPLE_RATE, true)
  view.setUint32(28, SAMPLE_RATE * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true)
  }
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return `data:audio/wav;base64,${btoa(binary)}`
}

function renderCue(seconds, draw) {
  const buffer = new Float32Array(Math.ceil(SAMPLE_RATE * seconds))
  draw(buffer)
  return encodeWavDataUrl(buffer)
}

/** Synthesizes cached Blue-hour Persona-inspired UI tactile WAV cues once per session. */
export function createUiSfxUrls() {
  if (cachedUrls) return cachedUrls
  cachedUrls = Object.freeze({
    nav: renderCue(0.088, s => {
      crispTick(s, 0.012, 0.032, 3400)
      tone(s, 0, 1175, 1260, 0.048, 0.075)
      tone(s, 0.022, 1568, 1620, 0.06, 0.082, true)
    }),
    select: renderCue(0.06, s => {
      crispTick(s, 0.01, 0.028, 3000)
      tone(s, 0, 988, 1175, 0.048, 0.065)
    }),
    open: renderCue(0.155, s => {
      crispTick(s, 0.018, 0.025, 2600)
      tone(s, 0, 784, 830, 0.065, 0.068)
      tone(s, 0.026, 1175, 1200, 0.078, 0.072, true)
      tone(s, 0.054, 1568, 1585, 0.095, 0.08)
    }),
    close: renderCue(0.11, s => {
      tone(s, 0, 1046, 988, 0.055, 0.065)
      tone(s, 0.026, 698, 659, 0.08, 0.068, true)
    }),
    confirm: renderCue(0.19, s => {
      crispTick(s, 0.014, 0.028, 3600)
      tone(s, 0, 880, 892, 0.075, 0.072)
      tone(s, 0.032, 1318, 1330, 0.11, 0.078, true)
      tone(s, 0.062, 1760, 1780, 0.125, 0.086)
    }),
    toggleOff: renderCue(0.09, s => {
      tone(s, 0, 659, 587, 0.048, 0.065)
      tone(s, 0.022, 440, 415, 0.065, 0.065)
    }),
  })
  return cachedUrls
}
