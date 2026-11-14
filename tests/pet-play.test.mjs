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

test('flight follows curved segments, accelerates out of release and slows down before landing', () => {
  const flight = play.createPetFlight({ x: 500, y: 400 }, { width: 1440, height: 1000 }, () => .25)
  const p = ms => flight.sample(ms).position
  const distance = (a, b) => Math.hypot(a.x-b.x, a.y-b.y)
  assert.ok(distance(p(20),p(40)) > distance(p(0),p(20)) * 1.5, 'release must accelerate instead of moving linearly')
  const a = p(100), b = p(200), c = p(300)
  assert.ok(Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)) > 50, 'flight must bend, not merely ease along a straight chord')
  assert.ok(distance(p(flight.duration-80),p(flight.duration-40)) < distance(p(500),p(540)) * .1)
})

test('flight hits multiple walls, stays on screen, decelerates to a random target and finishes finitely', () => {
  assert.equal(typeof play.createPetFlight, 'function')
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 900, height: 600 }]) {
    const a = play.createPetFlight({ x: 120, y: 200 }, viewport, () => .25)
    let impacts = 0
    for (let t = 0; t <= a.duration; t += 16) {
      const state = a.sample(t)
      assert.ok(state.position.x >= 12 && state.position.x <= viewport.width - 144)
      assert.ok(state.position.y >= 12 && state.position.y <= viewport.height - 184)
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
