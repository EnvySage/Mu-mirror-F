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

export const petChargeTier = progress => progress < .3 ? 0 : progress < .7 ? 1 : 2

// Easing controls speed, never steering. Each leg keeps its heading until the
// visible sprite actually touches a viewport wall. No random mid-air waypoints.
export function createPetFlight(origin, viewport, random = Math.random, footprint = {left:0,top:0,right:132,bottom:132}) {
  const start = clampPetPosition(origin,viewport)
  const wall = {left:-footprint.left,right:viewport.width-footprint.right,top:-footprint.top,bottom:viewport.height-footprint.bottom}
  const rest = {left:12,right:Math.max(12,viewport.width-144),top:12,bottom:Math.max(12,viewport.height-184)}
  const duration = 3400 + random()*500, heading = .35 + random()*.85
  let direction = {x:Math.cos(heading)*(random()<.5?-1:1),y:Math.sin(heading)*(random()<.5?-1:1)}
  const minimumHits = 4 + Math.floor(random()*3)
  const legs = [], contacts = []
  let position = {...start}, distance = 0
  function restingInterval(point,vector,limit) {
    let enter = 0, exit = limit
    for (const [axis,min,max] of [['x',rest.left,rest.right],['y',rest.top,rest.bottom]]) {
      const a = (min-point[axis])/vector[axis], b = (max-point[axis])/vector[axis]
      enter = Math.max(enter,Math.min(a,b)); exit = Math.min(exit,Math.max(a,b))
    }
    return exit >= enter ? [enter,exit] : null
  }
  for (let i=0;i<40;i++) {
    const dx = ((direction.x>0?wall.right:wall.left)-position.x)/direction.x
    const dy = ((direction.y>0?wall.bottom:wall.top)-position.y)/direction.y
    let length = Math.max(0,Math.min(dx,dy)), finish = false
    if (contacts.length >= minimumHits) {
      const interval = restingInterval(position,direction,length)
      if (interval) { length = interval[0]+(interval[1]-interval[0])*(.2+random()*.6); finish = true }
    }
    const next = {x:position.x+direction.x*length,y:position.y+direction.y*length}
    const axes = []
    if (!finish) {
      if (Math.abs(dx-length)<.000001) { next.x=direction.x>0?wall.right:wall.left; axes.push('x') }
      if (Math.abs(dy-length)<.000001) { next.y=direction.y>0?wall.bottom:wall.top; axes.push('y') }
    }
    legs.push({from:{...position},to:next,fromDistance:distance,toDistance:distance+length})
    distance += length; position = next
    if (finish) break
    contacts.push({distance,position:{...position},axes})
    direction = {x:axes.includes('x')?-direction.x:direction.x,y:axes.includes('y')?-direction.y:direction.y}
  }
  const target = {...position}
  function progress(t) {
    const ramp=.12, area=ramp/2+(1-ramp)/3
    return t<ramp?t*t/(2*ramp*area):(ramp/2+(1-ramp)/3*(1-((1-t)/(1-ramp))**3))/area
  }
  for (const contact of contacts) {
    let low=0,high=1
    for (let i=0;i<50;i++) {const mid=(low+high)/2;if(progress(mid)*distance<contact.distance)low=mid;else high=mid}
    contact.time=(low+high)/2*duration
  }
  return {
    duration,target,contacts,
    sample(ms) {
      if(ms>=duration)return {position:{...target},angle:0,speed:0,impacts:contacts.length,finished:true}
      const t=Math.max(0,ms)/duration, ramp=.12, area=ramp/2+(1-ramp)/3
      const rate=t<ramp?t/(ramp*area):((1-t)/(1-ramp))**2/area
      const travelled=progress(t)*distance
      const leg=legs.find(leg=>leg.toDistance>=travelled)||legs.at(-1)
      const mix=(travelled-leg.fromDistance)/Math.max(.000001,leg.toDistance-leg.fromDistance)
      return {position:{x:leg.from.x+(leg.to.x-leg.from.x)*mix,y:leg.from.y+(leg.to.y-leg.from.y)*mix},
        angle:0,speed:rate*distance/duration*1000,impacts:contacts.filter(at=>at.distance<=travelled+.0000001).length,finished:false}
    },
  }
}
