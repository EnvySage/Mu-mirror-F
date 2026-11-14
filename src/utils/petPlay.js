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
  let cancelled = false, charged = false
  return {
    move(next) { if (Math.hypot(next.x - pointer.x, next.y - pointer.y) > 6) cancelled = true },
    sample(now) {
      if (cancelled) return { progress: 0, soundLevel: 0, launch: false }
      const held = Math.max(0, now - start - 220)
      charged ||= held > 0
      return { progress: 1 - Math.exp(-held / 1600), soundLevel: 1 - Math.exp(-held / 5000), launch: false }
    },
    cancel() { cancelled = true },
    end() {
      const result = { click: !cancelled && !charged, launch: !cancelled && charged }
      cancelled = true
      return result
    },
  }
}

function cubic(a, b, c, d, t) {
  const u = 1 - t
  return { x: u*u*u*a.x + 3*u*u*t*b.x + 3*u*t*t*c.x + t*t*t*d.x,
    y: u*u*u*a.y + 3*u*u*t*b.y + 3*u*t*t*c.y + t*t*t*d.y }
}

// Wall contacts and every control point stay in the viewport's convex bounds.
// Arc-length sampling keeps acceleration independent of segment length/curvature.
export function createPetFlight(origin, viewport, random = Math.random) {
  const start = clampPetPosition(origin, viewport)
  const bounds = clampPetPosition({ x: Infinity, y: Infinity }, viewport)
  const spanX = Math.max(1, bounds.x - 12), spanY = Math.max(1, bounds.y - 12)
  const clamp = point => clampPetPosition(point, viewport)
  const duration = 3400 + random() * 500
  const target = { x: 12 + random() * spanX, y: 12 + random() * spanY }
  const normals = [{x:1,y:0},{x:0,y:1},{x:-1,y:0},{x:0,y:-1}]
  const firstWall = Math.floor(random() * 4)
  const stops = [{ ...start, wall: null }]
  for (let i = 0; i < 5; i++) {
    const wall = (firstWall + i * 3) % 4, fraction = .15 + random() * .7
    stops.push({ wall, x: wall === 0 ? 12 : wall === 2 ? bounds.x : 12 + spanX * fraction,
      y: wall === 1 ? 12 : wall === 3 ? bounds.y : 12 + spanY * fraction })
  }
  stops.push({ ...target, wall: null })
  const samples = [{position:start,distance:0}], contacts = []
  let distance = 0
  const inward = point => {
    const n = normals[point.wall]
    return clamp({x:point.x + n.x * spanX * (.2 + random() * .2) + n.y * spanX * (random() - .5) * .3,
      y:point.y + n.y * spanY * (.2 + random() * .2) + n.x * spanY * (random() - .5) * .3})
  }
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i-1], d = stops[i], dx = d.x-a.x, dy = d.y-a.y
    const bend = (random() < .5 ? -1 : 1) * (.25 + random() * .25)
    const b = a.wall === null ? clamp({x:a.x+dx*.25-dy*bend,y:a.y+dy*.25+dx*bend}) : inward(a)
    const c = d.wall === null ? { ...target } : inward(d)
    for (let j = 1; j <= 48; j++) {
      const point = cubic(a,b,c,d,j/48), previous = samples.at(-1).position
      distance += Math.hypot(point.x-previous.x, point.y-previous.y)
      samples.push({position:point,distance})
    }
    if (d.wall !== null) contacts.push(distance)
  }
  function progress(t) {
    const ramp = .12, area = ramp/2 + (1-ramp)/3
    return t < ramp ? t*t/(2*ramp*area)
      : (ramp/2+(1-ramp)/3*(1-((1-t)/(1-ramp))**3))/area
  }
  return {
    duration, target,
    sample(ms) {
      if (ms >= duration) return { position:{...target}, angle:0, impacts:contacts.length, finished:true }
      const fraction = progress(Math.max(0,ms)/duration), travelled = fraction * distance
      let low = 1, high = samples.length-1
      while (low < high) { const mid = (low+high)>>1; if (samples[mid].distance < travelled) low = mid+1; else high = mid }
      const a = samples[low-1], b = samples[low], mix = (travelled-a.distance)/Math.max(.000001,b.distance-a.distance)
      return { position:clamp({x:a.position.x+(b.position.x-a.position.x)*mix,y:a.position.y+(b.position.y-a.position.y)*mix}),
        angle:fraction*1080+Math.sin(fraction*Math.PI)*20,
        impacts:contacts.filter(at=>at<=travelled).length, finished:false }
    },
  }
}
