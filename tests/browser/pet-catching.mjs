// Browser interactions use local HTTP fixtures; no model calls or business writes.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.PET_UI_URL || 'http://127.0.0.1:5173', out = '.verify/pet-catching'
await mkdir(out,{recursive:true})
const browser = await chromium.launch({channel:'chrome',headless:true})
const context = await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'no-preference'})
const page = await context.newPage(), errors = [], writes = []
page.on('pageerror',e=>errors.push(e.message))
page.on('request',r=>{if(r.method()!=='GET')writes.push(r.url())})
const task={id:'baseline',label:'对话',scene:'chat',model:'deepseek',provider:'deepseek',status:'complete',completedAt:'2026-11-14T01:00:00Z',totalTokens:50,requestCount:1,unknownCount:0,incompleteCount:0,credits:[]}
let recent=[task]
await context.addInitScript(()=>{
  localStorage.setItem('mirror_token','catch-fixture')
  localStorage.setItem('mirror_user',JSON.stringify({id:'catch-account',username:'抓取测试'}))
  localStorage.setItem('mirror.presentation-mode','desktop')
  const native=requestAnimationFrame.bind(window)
  window.heldCatchFrames=[]
  window.requestAnimationFrame=callback=>native(time=>{if(window.pauseCatchFrames)window.heldCatchFrames.push(callback);else callback(time)})
  window.resumeCatchFrames=()=>{window.pauseCatchFrames=false;for(const cb of window.heldCatchFrames.splice(0))native(cb)}
  window.petCatchSoundPeaks=[]
  const NativeAudio=window.AudioContext
  window.AudioContext=class extends NativeAudio {
    createGain(){const gain=super.createGain(),ramp=gain.gain.linearRampToValueAtTime.bind(gain.gain)
      gain.gain.linearRampToValueAtTime=(value,time)=>{window.petCatchSoundPeaks.push({value,phase:document.querySelector('.desktop-pet')?.dataset.playPhase});return ramp(value,time)}
      return gain
    }
  }
})
await context.route(url=>url.pathname.startsWith('/api/'),async route=>{
  const path=new URL(route.request().url()).pathname.replace('/api','')
  let data=[]
  if(path==='/settings')data={aiModel:'deepseek',aiProvider:'deepseek'}
  else if(path==='/ai-usage/tasks')data={items:recent,nextCursor:null}
  else if(path==='/ai-usage/summary')data={...task,taskCount:recent.length}
  else if(path==='/glossary')data={pending:[],confirmed:[],dismissed:[]}
  else if(path==='/stats')data={total:0,todo:{openItems:[]}}
  else if(path==='/achievements')data={catalog:[],notifications:[]}
  else if(path==='/model-profiles')data={items:[],activeProfileId:null}
  await route.fulfill({json:{code:200,data}})
})
const pet=page.locator('.desktop-pet'), body=page.locator('.pet-body')
async function down(){const b=await body.boundingBox();await page.mouse.move(b.x+65,b.y+60);await page.mouse.down()}
async function phase(value){await page.waitForFunction(value=>document.querySelector('.desktop-pet')?.dataset.playPhase===value,value,{polling:30})}
async function recovery(value){await page.waitForFunction(value=>document.querySelector('.desktop-pet')?.dataset.recovery===value,value,{polling:30})}
try{
  await page.goto(base+'/models');await pet.waitFor()
  await down();await page.waitForTimeout(500);await page.mouse.up();await phase('flying')
  await page.evaluate(()=>{window.pauseCatchFrames=true});await page.waitForTimeout(40)
  const frozen=await body.boundingBox()
  await page.mouse.move(frozen.x+65,frozen.y+60);await page.mouse.down()
  assert.equal(await pet.getAttribute('data-play-phase'),'caught','clicking a flying pet must catch it')
  await page.evaluate(()=>window.resumeCatchFrames());await page.waitForTimeout(120)
  const held=await body.boundingBox()
  assert.ok(Math.abs(held.x-frozen.x)<1 && Math.abs(held.y-frozen.y)<1,`caught motion must stay stopped: ${JSON.stringify({frozen,held})}`)
  await page.mouse.move(500,400);await page.waitForTimeout(100)
  await page.screenshot({path:out+'/caught.png'})
  await page.mouse.up();await phase('idle')
  await page.waitForTimeout(600)
  assert.equal(await pet.getAttribute('data-play-phase'),'idle','release after catching places it, never launches again')
  assert.equal(await page.locator('.pet-bubble-content').count(),0,'catch release cannot become a usage click')
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('mirror.pet.preferences.catch-account')).position)
  const placed=await pet.boundingBox()
  assert.ok(Math.abs(saved.x-placed.x)<1 && Math.abs(saved.y-placed.y)<1)

  await page.evaluate(()=>document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('aiUsage').setPreference({character:'grok'}))
  await down();await page.waitForTimeout(450)
  const low=await page.locator('.pet-bubble p').innerText()
  await page.waitForTimeout(900)
  const medium=await page.locator('.pet-bubble p').innerText()
  await page.waitForTimeout(1500)
  const high=await page.locator('.pet-bubble p').innerText()
  assert.equal(new Set([low,medium,high]).size,3,'redness stages need distinct protests')
  await page.screenshot({path:out+'/protest.png'})
  await page.evaluate(()=>{
    window.impactFeedback=[];window.petCatchSoundPeaks=[];let last=''
    const capture=()=>{const el=document.querySelector('.pet-impact');if(el&&el.dataset.impactId!==last){last=el.dataset.impactId;window.impactFeedback.push({strength:+el.dataset.strength,stars:el.querySelectorAll('.pet-impact-star').length})}}
    window.impactObserver=new MutationObserver(capture);window.impactObserver.observe(document.body,{subtree:true,attributes:true,childList:true})
  })
  await page.mouse.up();await phase('flying');await phase('idle');await recovery('dizzy')
  const feedback=await page.evaluate(()=>{window.impactObserver.disconnect();return window.impactFeedback})
  assert.ok(feedback.length>=3 && feedback.every(item=>item.stars===2))
  assert.ok(feedback[0].strength>feedback.at(-1).strength,'impact feedback must soften as motion slows')
  const volumes=await page.evaluate(()=>window.petCatchSoundPeaks.filter(p=>p.phase==='flying').map(p=>p.value))
  assert.ok(volumes.length>=3 && volumes[0]>volumes.at(-1),'actual bounce volume must soften with velocity')
  await page.screenshot({path:out+'/dizzy.png'})
  await recovery('waking');await page.screenshot({path:out+'/waking.png'})
  await recovery('sulking');await page.screenshot({path:out+'/sulking.png'})
  await body.click();await recovery('idle')
  assert.match(await page.locator('.pet-bubble p').innerText(),/哼|原谅|算|下次/)
  await page.screenshot({path:out+'/soothed.png'})
  const soothed=await page.locator('.pet-bubble p').innerText()
  await page.waitForTimeout(2400)
  assert.equal(await page.locator('.pet-bubble p').innerText(),soothed,'old sulking timer must not overwrite soothing')

  recent=[{...task,id:'new-bill',label:'新用量',completedAt:'2026-11-14T02:00:00Z'},task]
  await page.evaluate(()=>document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('aiUsage').poll())
  await page.locator('.pet-receipt').waitFor()
  await page.locator('.pet-receipt').evaluate(el=>{for(const animation of el.getAnimations()){animation.pause();animation.currentTime=250}})
  await page.screenshot({path:out+'/receipt.png'})
  assert.match(await page.locator('.pet-bubble-content').innerText(),/新用量.*用量已记录[\s\S]*50 Token/)
  await down();await page.waitForTimeout(500);await page.mouse.up();await phase('flying');await phase('idle')
  await recovery('dizzy');await recovery('waking');await recovery('idle')
  await down();await page.waitForTimeout(500);await page.mouse.up();await phase('flying');await phase('idle');await recovery('dizzy')
  await page.keyboard.press('Escape');await recovery('idle');await page.waitForTimeout(1500)
  assert.equal(await page.locator('.pet-bubble p').count(),0,'Escape must cancel recovery and its delayed dialogue')
  await down();await page.waitForTimeout(500);await page.mouse.up();await phase('flying');await phase('idle');await recovery('dizzy')
  await page.evaluate(()=>{document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('auth').user={id:'next-catch-account',username:'下个账号'}})
  await page.waitForTimeout(2100);await recovery('idle')
  assert.equal(await page.locator('.pet-bubble p').count(),0,'old account recovery must not deliver dialogue after switching')
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[])
  const result={passed:true,catchAndDrag:true,dropNeverLaunches:true,protestStages:3,impactFeedback:feedback,bounceVolumes:volumes,recovery:['dizzy','waking','sulking','idle'],soothing:true,lateRecoveryCancelled:true,accountRecoveryCancelled:true,escapeRecoveryCancelled:true,naturalRecovery:true,receiptArrival:true,modelRequests:0,pageErrors:errors}
  await writeFile(out+'/result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result))
}catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e}finally{await browser.close()}
