import { clampPetPosition } from './aiUsage.js'

export function createPetTapSequence() {
  let last = -Infinity, index = 0
  return {
    tap(now) {
      const recent = now - last > 1600
      last = now
      if (recent) index = 0
      return { recent, index: recent ? 0 : index++ }
    },
    reset() { last = -Infinity; index = 0 },
  }
}

export function createPetPress(pointer, start) {
  let cancelled = false, charged = false, launched = false
  return {
    move(next) { if (Math.hypot(next.x - pointer.x, next.y - pointer.y) > 6) cancelled = true },
    sample(now) {
      if (cancelled || launched) return { progress: 0, launch: false }
      const progress = Math.max(0, Math.min(1, (now - start - 220) / 1280))
      charged ||= progress > 0
      launched = progress === 1
      return { progress, launch: launched }
    },
    cancel() { cancelled = true },
    end() { const click = !cancelled && !charged && !launched; cancelled = true; return { click } },
  }
}

// Analytic wall reflection avoids tunnelling on slow frames. A final ease-out
// brings the pet to a separately chosen position instead of parking at a wall.
export function createPetFlight(origin, viewport, random = Math.random) {
  const start = clampPetPosition(origin, viewport)
  const bounds = clampPetPosition({ x: Infinity, y: Infinity }, viewport)
  const spanX = Math.max(1, bounds.x - 12), spanY = Math.max(1, bounds.y - 12)
  const bounceMs = 1900 + random() * 300, settleMs = 700
  const duration = bounceMs + settleMs
  const target = { x: 12 + random() * spanX, y: 12 + random() * spanY }
  const vx = (random() < .5 ? -1 : 1) * (2.8 * spanX / (bounceMs / 1000) + 240)
  const vy = (random() < .5 ? -1 : 1) * (2.8 * spanY / (bounceMs / 1000) + 240)
  function reflect(value, span) {
    const cycle = ((value % (2 * span)) + 2 * span) % (2 * span)
    return 12 + (cycle > span ? 2 * span - cycle : cycle)
  }
  function bounced(ms) {
    const t = Math.min(ms, bounceMs) / 1000
    const travel = t * (1 - .16 * ms / bounceMs)
    const x = start.x - 12 + vx * travel, y = start.y - 12 + vy * travel
    return { position: { x: reflect(x, spanX), y: reflect(y, spanY) }, impacts: Math.abs(Math.floor(x / spanX)) + Math.abs(Math.floor(y / spanY)) }
  }
  const end = bounced(bounceMs)
  return {
    duration, target,
    sample(ms) {
      ms = Math.max(0, ms)
      if (ms >= duration) return { position: { ...target }, angle: 0, impacts: end.impacts, finished: true }
      if (ms <= bounceMs) return { ...bounced(ms), angle: 720 * ms / bounceMs, finished: false }
      const remaining = (1 - (ms - bounceMs) / settleMs) ** 3
      return { position: { x: target.x + (end.position.x - target.x) * remaining, y: target.y + (end.position.y - target.y) * remaining }, angle: -18 * remaining, impacts: end.impacts, finished: false }
    },
  }
}
