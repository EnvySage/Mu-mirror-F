// Local HTTP fixtures only: no real accounts, business writes or model calls.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.PET_UI_URL || 'http://127.0.0.1:5173'
const out = '.verify/pet-play'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'no-preference' })
const page = await context.newPage(), errors = [], writes = []
page.on('pageerror', error => errors.push(error.message))
page.on('request', request => { if (request.method() !== 'GET') writes.push(request.url()) })
const task = { id: 'last-task', scene: 'chat', label: '最近对话', model: 'deepseek', provider: 'deepseek', status: 'complete', completedAt: '2026-11-14T03:00:00Z', totalTokens: 76, requestCount: 1, unknownCount: 0, incompleteCount: 0, activeCount: 0, credits: [] }
await context.addInitScript(() => {
  localStorage.setItem('mirror_token', 'play-fixture')
  localStorage.setItem('mirror_user', JSON.stringify({ id: 'play-account', username: '弹射测试' }))
  localStorage.setItem('mirror.presentation-mode', 'desktop')
  window.petAudioEvents = []
  const nextFrame = window.requestAnimationFrame.bind(window)
  window.heldPetFrames = []
  window.requestAnimationFrame = callback => nextFrame(time => {
    if (window.freezePetWallFrame) window.heldPetFrames.push(callback)
    else callback(time)
  })
  window.resumePetWallFrame = () => {
    window.freezePetWallFrame = false
    for (const callback of window.heldPetFrames.splice(0)) nextFrame(callback)
  }
  const NativeAudio = window.AudioContext
  window.AudioContext = class extends NativeAudio {
    createOscillator() {
      const oscillator = super.createOscillator()
      const set = oscillator.frequency.setValueAtTime.bind(oscillator.frequency)
      oscillator.frequency.setValueAtTime = (value, at) => {
        window.petAudioEvents.push({ frequency: value, at: performance.now(), phase: document.querySelector('.desktop-pet')?.dataset.playPhase })
        return set(value, at)
      }
      return oscillator
    }
  }
})
await context.route(url => url.pathname.startsWith('/api/'), async route => {
  const path = new URL(route.request().url()).pathname.replace('/api', '')
  let data = []
  if (path === '/settings') data = { aiModel: 'deepseek', aiProvider: 'deepseek' }
  else if (path === '/ai-usage/tasks') data = { items: [task], nextCursor: null }
  else if (path.startsWith('/ai-usage/tasks/')) data = { ...task, attempts: [] }
  else if (path === '/ai-usage/summary') data = { ...task, taskCount: 1 }
  else if (path === '/glossary') data = { pending: [], confirmed: [], dismissed: [] }
  else if (path === '/stats') data = { total: 0, todo: { openItems: [] } }
  else if (path === '/achievements') data = { catalog: [], notifications: [] }
  else if (path === '/model-profiles') data = { items: [], activeProfileId: null }
  await route.fulfill({ json: { code: 200, data } })
})
const pet = page.locator('.desktop-pet'), body = page.locator('.pet-body')
async function idle() { await page.waitForFunction(() => document.querySelector('.desktop-pet')?.dataset.playPhase === 'idle') }
async function down() { const b = await body.boundingBox(); await page.mouse.move(b.x + 65, b.y + 60); await page.mouse.down() }
try {
  await page.goto(base + '/models'); await pet.waitFor()
  await page.waitForFunction(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('aiUsage')?.data.recent.length === 1)
  await body.click()
  const outline = await body.evaluate(el => getComputedStyle(el).outlineStyle)
  assert.equal(outline,'none','portrait must not show a focus border')
  assert.match(await page.locator('.pet-bubble-content').innerText(), /最近一次.*最近对话[\s\S]*76 Token/)
  await body.click()
  const first = await page.locator('.pet-bubble p').innerText()
  await body.click(); assert.notEqual(await page.locator('.pet-bubble p').innerText(), first)
  await page.waitForTimeout(1700); await body.click()
  assert.match(await page.locator('.pet-bubble-content').innerText(), /最近一次/)
  await page.locator('.pet-bubble-content').click(); await page.locator('.usage-detail').waitFor()
  await page.evaluate(()=>document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/models'))
  await page.locator('.model-heading').waitFor()

  // Every identity gets its own voice; these clicks remain entirely local.
  const voices = {}
  for (const id of ['deepseek','gemini','claude','gpt','grok','glm','kimi','qwen']) {
    await page.evaluate(id => { document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('aiUsage').setPreference({ character: id }) }, id)
    await body.click(); await body.click()
    voices[id] = await page.locator('.pet-bubble p').innerText()
  }
  assert.equal(new Set(Object.values(voices)).size, 8)

  await down(); await page.waitForTimeout(800)
  assert.equal(await pet.getAttribute('data-play-phase'), 'charging')
  assert.ok(Number(await pet.getAttribute('data-charge')) > .3)
  const squash = await page.locator('.pet-play-shape').evaluate(el => getComputedStyle(el).transform)
  await page.screenshot({ path: out + '/charging.png' })
  assert.equal(await pet.getAttribute('data-expression'),'angry')
  await page.waitForTimeout(2300)
  assert.equal(await pet.getAttribute('data-play-phase'),'charging','hold must not auto launch')
  assert.equal(await pet.getAttribute('data-expression'),'overheated')
  await page.screenshot({ path: out + '/overheated.png' })
  await page.waitForTimeout(1500)
  assert.equal(await pet.getAttribute('data-play-phase'),'charging','sound and charge continue until release')
  await page.evaluate(() => {
    window.flightSamples = []; window.petWallHits = []
    const capture = () => {
      const pet = document.querySelector('.desktop-pet')
      if (!pet) return
      const b = pet.getBoundingClientRect()
      window.flightSamples.push({ x: b.x, y: b.y, impacts: +pet.dataset.impacts, phase: pet.dataset.playPhase })
      if (['charging','flying'].includes(pet.dataset.playPhase)) requestAnimationFrame(capture)
    }; capture()
  })
  const footprint = await page.evaluate(async () => {
    const id = document.querySelector('.desktop-pet').dataset.character
    async function measure(id) {
    const img = new Image(); img.src = `/pets/${id}-reactions.png`; await img.decode()
    const size = img.width/2, canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size
    const ctx = canvas.getContext('2d'); ctx.drawImage(img,size,size,size,size,0,0,size,size)
    const pixels = ctx.getImageData(0,0,size,size).data
    let left=size,top=size,right=0,bottom=0
    for(let y=0;y<size;y++) for(let x=0;x<size;x++) if(pixels[(y*size+x)*4+3]>=16) {
      left=Math.min(left,x);right=Math.max(right,x+1);top=Math.min(top,y);bottom=Math.max(bottom,y+1)
    }
    return {left:left*132/size,top:top*132/size,right:right*132/size,bottom:bottom*132/size}
    }
    const {PET_FOOTPRINTS} = await import('/src/utils/petFootprints.js')
    for(const [character,expected] of Object.entries(PET_FOOTPRINTS)) {
      const actual = await measure(character)
      for(const key of ['left','top','right','bottom']) if(Math.abs(actual[key]-expected[key])>.000001) throw Error(`Re-measure ${character} artwork bounds before changing collision physics`)
    }
    const footprint = await measure(id)
    window.petFlightFootprint = footprint
    let last = 0
    window.petWallObserver = new MutationObserver(() => {
      const pet = document.querySelector('.desktop-pet')
      if (pet?.dataset.playPhase !== 'flying' || +pet.dataset.impacts <= last) return
      last = +pet.dataset.impacts
      const box = pet.querySelector('.pet-sprite').getBoundingClientRect()
      window.petWallHits.push({left:box.x+footprint.left,top:box.y+footprint.top,right:box.x+footprint.right,bottom:box.y+footprint.bottom})
      if(window.petWallHits.length===1) window.freezePetWallFrame = true
    })
    window.petWallObserver.observe(document.querySelector('.desktop-pet'),{attributes:true})
    return footprint
  })
  await page.mouse.up()
  await page.waitForFunction(() => document.querySelector('.desktop-pet')?.dataset.playPhase === 'flying')
  await page.waitForFunction(() => window.freezePetWallFrame === true,null,{polling:50})
  await page.screenshot({path:out+'/exact-wall-contact.png'})
  await page.evaluate(() => window.resumePetWallFrame())
  await page.screenshot({ path: out + '/flying.png' }); await idle()
  const samples = await page.evaluate(() => window.flightSamples)
  assert.ok(samples.length > 25)
  assert.ok(Math.max(...samples.map(s => s.impacts)) >= 3)
  assert.ok(samples.every(s => s.x+footprint.left >= -.1 && s.x+footprint.right <= 1440.1 && s.y+footprint.top >= -.1 && s.y+footprint.bottom <= 1000.1))
  const wallHits = await page.evaluate(() => {window.petWallObserver.disconnect();return window.petWallHits})
  assert.ok(wallHits.length >= 3,'actual rendered frames must show contacts')
  for(const hit of wallHits) assert.ok(Math.min(Math.abs(hit.left),Math.abs(hit.top),Math.abs(hit.right-1440),Math.abs(hit.bottom-1000))<.1,'each rebound must visibly touch an actual viewport wall')
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('mirror.pet.preferences.play-account')).position)
  const landed = await pet.boundingBox()
  assert.ok(Math.abs(saved.x - landed.x) < 1 && Math.abs(saved.y - landed.y) < 1)
  assert.equal(await pet.getAttribute('data-expression'),'dizzy')
  await page.waitForTimeout(350)
  const finalShape = await page.locator('.pet-play-shape').evaluate(el=>getComputedStyle(el).transform)
  assert.equal(finalShape,'none','landing must not tween through extra full rotations')
  await page.screenshot({ path: out + '/landed.png' })
  const chargeAudio = await page.evaluate(() => window.petAudioEvents.filter(e => e.phase === 'charging' && e.frequency !== 1050))
  assert.ok(chargeAudio.length >= 6, 'actual gesture must generate audible charge tones')
  assert.ok(chargeAudio.at(-1).frequency > chargeAudio[0].frequency * 2)
  assert.ok(chargeAudio.at(-1).at - chargeAudio.at(-2).at < chargeAudio[1].at - chargeAudio[0].at, 'charge tones must accelerate')

  // Moving a held pointer remains drag, even if held beyond the launch time.
  const initial = await body.boundingBox()
  await down(); await page.mouse.move(initial.x + 35, initial.y + 30)
  await page.waitForTimeout(1700)
  assert.equal(await pet.getAttribute('data-play-phase'), 'dragging')
  await page.mouse.up(); await idle()
  await down(); await page.waitForTimeout(550); await page.mouse.up(); await idle()
  await page.waitForTimeout(1100)
  await idle()

  // External modal and account switch stop charging/flight and any sound.
  await down(); await page.waitForTimeout(500)
  await page.evaluate(() => { const d = document.createElement('dialog'); d.id = 'play-modal'; document.body.append(d); d.showModal() })
  await page.mouse.up(); await page.waitForTimeout(1700)
  assert.equal(await pet.count(), 0)
  await page.evaluate(() => document.querySelector('#play-modal').remove()); await idle()
  await down(); await page.waitForTimeout(500); await page.mouse.up()
  await page.waitForFunction(() => document.querySelector('.desktop-pet')?.dataset.playPhase === 'flying')
  await page.keyboard.press('Escape'); await idle()
  await down(); await page.waitForTimeout(500)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.mouse.up(); await idle()
  await down(); await page.waitForTimeout(500); await page.mouse.up()
  await page.waitForFunction(() => document.querySelector('.desktop-pet')?.dataset.playPhase === 'flying')
  await page.evaluate(() => { document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('auth').user = { id: 'next-play-account', username: '下个账号' } })
  await idle()
  assert.equal(await page.evaluate(() => localStorage.getItem('mirror.pet.preferences.next-play-account')), null, 'cancelled old-account flight must not save into new account')
  assert.equal(await page.locator('.pet-bubble-content').count(), 0)

  const audio = await page.evaluate(async () => {
    const { rubberTone } = await import('/src/utils/petSound.js')
    const render = async level => {
      const ctx = new OfflineAudioContext(1, 12000, 48000)
      rubberTone(ctx, 'charge', level)
      const buffer = await ctx.startRendering(), data = buffer.getChannelData(0)
      let peak = 0, crossings = 0
      for (let i = 1; i < 3500; i++) { peak = Math.max(peak, Math.abs(data[i])); if (data[i - 1] <= 0 && data[i] > 0) crossings++ }
      return { peak, crossings }
    }
    return { low: await render(0), high: await render(1) }
  })
  assert.ok(audio.low.peak > .01 && audio.high.peak < .1)
  assert.ok(audio.high.crossings > audio.low.crossings * 3)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await down(); await page.waitForTimeout(1700); await page.mouse.up(); await idle()
  await page.setViewportSize({ width: 1000, height: 650 }); await idle()
  const small = await pet.boundingBox()
  assert.ok(small.x >= 12 && small.x + small.width <= 1000 && small.y + small.height <= 650)
  assert.deepEqual(errors, []); assert.deepEqual(writes, [])
  const result = { passed: true, recentRecall: true, personalityVoices: 8, borderless:true, releaseOnlyLaunch:true, overheatedThenDizzy:true, chargeTransform: squash, flightFrames: samples.length, impacts: Math.max(...samples.map(s => s.impacts)), visibleFootprint:footprint,exactWallContacts:wallHits, persistedLanding: true, dragCancellation: true, modalCancellation: true, escapeCancellation: true, blurCancellation: true, accountCancellation: true, reducedMotion: true, audio, acceleratingChargeTones: chargeAudio.length, modelRequests: 0, pageErrors: errors }
  await writeFile(out + '/result.json', JSON.stringify(result, null, 2)); console.log(JSON.stringify(result))
} catch (error) { await page.screenshot({ path: out + '/failure.png' }).catch(() => {}); throw error }
finally { await browser.close() }
