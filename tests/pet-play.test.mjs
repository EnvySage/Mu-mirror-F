import test from 'node:test'
import assert from 'node:assert/strict'
import * as play from '../src/utils/petPlay.js'

test('a pause starts a latest-receipt click; consecutive taps select different personality tips', () => {
  assert.equal(typeof play.createPetTapSequence, 'function')
  const taps = play.createPetTapSequence()
  assert.deepEqual(taps.tap(0), { recent: true, index: 0 })
  assert.deepEqual(taps.tap(200), { recent: false, index: 0 })
  assert.deepEqual(taps.tap(400), { recent: false, index: 1 })
  assert.deepEqual(taps.tap(2500), { recent: true, index: 0 })
  taps.reset()
  assert.equal(taps.tap(2600).recent, true)
})

test('hold never auto launches; redness and sound keep rising until release requests launch', () => {
  assert.equal(typeof play.createPetPress, 'function')
  const press = play.createPetPress({ x: 30, y: 40 }, 0)
  assert.equal(press.sample(100).progress, 0)
  const middle = press.sample(800)
  assert.ok(middle.progress > .3 && middle.progress < .7)
  assert.equal(middle.launch, false)
  const full = press.sample(1800), longer = press.sample(6000)
  assert.equal(full.launch, false)
  assert.equal(longer.launch, false)
  assert.ok(longer.progress > full.progress)
  assert.ok(longer.soundLevel > full.soundLevel)
  const release = press.end()
  assert.equal(release.click, false)
  assert.equal(release.launch, true)
})

test('drag and pointer cancellation never launch; a charged release launches and a tap remains a click', () => {
  assert.equal(typeof play.createPetPress, 'function')
  const drag = play.createPetPress({ x: 30, y: 40 }, 0)
  drag.move({ x: 50, y: 40 })
  assert.equal(drag.sample(1800).launch, false)
  assert.equal(drag.end().click, false)
  const early = play.createPetPress({ x: 0, y: 0 }, 0)
  early.sample(700)
  assert.deepEqual(early.end(), { click: false, launch: true })
  const tap = play.createPetPress({ x: 0, y: 0 }, 0)
  tap.sample(100)
  assert.equal(tap.end().click, true)
  const cancelled = play.createPetPress({ x: 0, y: 0 }, 0)
  cancelled.cancel()
  assert.equal(cancelled.sample(2000).launch, false)
  assert.equal(cancelled.end().click, false)
  assert.equal(cancelled.end().launch, false)
})

test('flight accelerates and slows using timing only; it cannot steer in mid-air', () => {
  const flight = play.createPetFlight({ x: 500, y: 400 }, { width: 1440, height: 1000 }, () => .25)
  const p = ms => flight.sample(ms).position
  const distance = (a, b) => Math.hypot(a.x-b.x, a.y-b.y)
  assert.ok(distance(p(20),p(40)) > distance(p(0),p(20)) * 1.5, 'release must accelerate instead of moving linearly')
  const a = p(100), b = p(200), c = p(300)
  assert.ok(Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)) < .001, 'fly in one direction until actually hitting a wall; apply Bezier to timing only')
  assert.ok(distance(p(flight.duration-80),p(flight.duration-40)) < distance(p(500),p(540)) * .1)
})

test('flight hits multiple walls, stays on screen, decelerates to a random target and finishes finitely', () => {
  assert.equal(typeof play.createPetFlight, 'function')
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 900, height: 600 }]) {
    const a = play.createPetFlight({ x: 120, y: 200 }, viewport, () => .25)
    let impacts = 0
    for (let t = 0; t <= a.duration; t += 16) {
      const state = a.sample(t)
      assert.ok(state.position.x >= 0 && state.position.x <= viewport.width - 132)
      assert.ok(state.position.y >= 0 && state.position.y <= viewport.height - 132)
      impacts = Math.max(impacts, state.impacts)
    }
    const final = a.sample(a.duration + 1000)
    assert.ok(impacts >= 3)
    assert.equal(final.finished, true)
    assert.equal(final.angle, 0)
    assert.deepEqual(final.position, a.target)
    const b = play.createPetFlight({ x: 120, y: 200 }, viewport, () => .75)
    assert.notDeepEqual(b.target, a.target)
  }
})

test('every bounce touches a real viewport edge and reflects only its normal velocity', () => {
  const viewport = {width:1440,height:1000}
  const footprint = {left:8,top:5,right:124,bottom:128}
  const flight = play.createPetFlight({x:500,y:400},viewport,()=>.25,footprint)
  assert.ok(Array.isArray(flight.contacts),'flight must expose exact contacts for rendering before reflection')
  assert.ok(flight.contacts.length >= 3)
  for (const contact of flight.contacts) {
    const at = flight.sample(contact.time).position
    const before = flight.sample(contact.time-.001).position, after = flight.sample(contact.time+.001).position
    const edgeX = Math.min(Math.abs(at.x+footprint.left),Math.abs(at.x+footprint.right-viewport.width))
    const edgeY = Math.min(Math.abs(at.y+footprint.top),Math.abs(at.y+footprint.bottom-viewport.height))
    assert.ok(Math.min(edgeX,edgeY)<.001,'visible artwork must touch the viewport, not a padded pet container')
    if (edgeX < .001) {
      assert.ok((at.x-before.x)*(after.x-at.x)<0,'horizontal velocity must reflect on a side wall')
      assert.ok((at.y-before.y)*(after.y-at.y)>0,'tangent velocity must retain its direction')
    } else {
      assert.ok((at.y-before.y)*(after.y-at.y)<0,'vertical velocity must reflect on top/bottom wall')
      assert.ok((at.x-before.x)*(after.x-at.x)>0,'tangent velocity must retain its direction')
    }
  }
})

test('random stops stay on the reflected route and inside the resting area without a final snap', () => {
  for(const viewport of [{width:900,height:600},{width:1440,height:1000},{width:1100,height:350},{width:900,height:220}]) {
    let seed = 17
    const random = () => { seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296 }
    for(let i=0;i<30;i++) {
      const flight=play.createPetFlight({x:300,y:100},viewport,random)
      assert.ok(flight.target.x>=12 && flight.target.x<=viewport.width-144)
      assert.ok(flight.target.y>=12 && flight.target.y<=Math.max(12,viewport.height-184))
      const near=flight.sample(flight.duration-.01).position
      assert.ok(Math.hypot(near.x-flight.target.x,near.y-flight.target.y)<.01,'decelerate along the original route; never teleport to a random endpoint')
    }
  }
})

test('reported speed matches actual motion so impact strength follows real velocity', () => {
  const flight=play.createPetFlight({x:500,y:400},{width:1440,height:1000},()=>.25)
  assert.equal(flight.sample(0).speed,0)
  for(const time of [50,100,700,1500,2500]) {
    const a=flight.sample(time-.01).position,b=flight.sample(time+.01).position
    const measured=Math.hypot(b.x-a.x,b.y-a.y)/.02*1000
    assert.ok(Math.abs(measured-flight.sample(time).speed)<.01)
  }
  assert.equal(flight.sample(flight.duration).speed,0)
})
