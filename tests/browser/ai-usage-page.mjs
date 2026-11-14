// Read-only HTTP fixtures: no model calls or business writes.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.PET_UI_URL || 'http://127.0.0.1:5173'
const out = '.verify/usage-page'
await mkdir(out, { recursive:true })
const browser = await chromium.launch({ channel:'chrome', headless:true })
const context = await browser.newContext({ viewport:{width:1440,height:1000}, reducedMotion:'reduce' })
await context.addInitScript(() => {
  localStorage.setItem('mirror_token', 'usage-page-fixture')
  localStorage.setItem('mirror_user', JSON.stringify({id:'usage-page-account', username:'用量预览'}))
  if(!localStorage.getItem('mirror.presentation-mode')) localStorage.setItem('mirror.presentation-mode', 'desktop')
})
let mode = 'normal', detailFails = false
const task = {id:'task-one', label:'随记整理', scene:'record_analysis', provider:'deepseek', model:'cn:deepseek-v4.1-flash', status:'complete', totalTokens:12580, inputTokens:10000, outputTokens:2580, requestCount:3, unknownCount:0, incompleteCount:0, credits:[], startedAt:'2026-11-14T03:00:00Z', completedAt:'2026-11-14T03:00:05Z'}
await context.route(url=>url.pathname.startsWith('/api/'), async route => {
  const path = new URL(route.request().url()).pathname.replace('/api','')
  let data = []
  if(path === '/settings') data = {aiProvider:'deepseek',aiModel:'deepseek',embeddingSource:'local'}
  else if(path === '/model-profiles') data = {items:[],activeProfileId:null}
  else if(path === '/glossary') data = {pending:[],confirmed:[],dismissed:[]}
  else if(path === '/ai-usage/summary') {
    if(mode==='failure') return route.fulfill({status:503,json:{message:'暂时无法读取用量'}})
    data = {totalTokens:mode==='credits'?null:mode==='empty'?0:86240,inputTokens:68000,outputTokens:18240,taskCount:mode==='empty'?0:12,requestCount:mode==='empty'?0:18,unknownCount:mode==='unknown'?2:0,incompleteCount:mode==='unknown'?1:0,activeCount:0,credits:mode==='credits'?[{channelKey:'a',channelName:'渠道 A',unit:'积分',amount:'123456789012345678.0000000001234'}]:[],timezone:'Asia/Shanghai',since:'2026-11-14T00:00:00Z'}
  } else if(path === '/ai-usage/tasks') data = {items:mode==='empty'?[]:[task,{...task,id:'task-two',label:'与我对话',scene:'chat',model:'claude-sonnet-4-5',provider:'anthropic',totalTokens:3200}],nextCursor:null}
  else if(path.startsWith('/ai-usage/tasks/')) {
    if(detailFails) return route.fulfill({status:503,json:{message:'请求明细暂不可用'}})
    data = {...task,id:path.split('/').at(-1),attempts:[{id:'one',model:task.model,status:'success',usageState:'complete',inputTokens:10000,outputTokens:2580,totalTokens:12580,latencyMs:820,httpStatus:200}]}
  }
  await route.fulfill({json:{code:200,data}})
})
const page = await context.newPage(), errors = [], writes = []
page.on('pageerror', error=>errors.push(error.message))
page.on('request', request=>{if(request.method()!=='GET') writes.push(request.url())})
const appRoute = path=>page.evaluate(path=>document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(path),path)
async function openPeek() {
  await page.locator('.pet-body').focus()
  await page.locator('.pet-toolbar').getByRole('button',{name:'用量',exact:true}).click()
}
try {
  await page.goto(base+'/models')
  await page.locator('.desktop-pet').waitFor()
  await openPeek()
  await page.locator('.usage-peek,.usage-panel').waitFor()
  await page.screenshot({path:out+'/initial.png'})
  assert.equal(await page.locator('.pet-panel-shade').count(),0,'quick usage must not dim or block the current page')
  const peek = page.getByRole('region',{name:'AI 用量速览'})
  await peek.waitFor()
  const box = await peek.boundingBox()
  assert.ok(box.width<=320 && box.height<=430,'quick view must remain a small pet-sized surface')
  assert.equal(await page.locator('[aria-modal="true"]').count(),0)
  assert.match(await peek.innerText(),/86,240/)
  await page.screenshot({path:out+'/desktop-peek.png'})
  const petBox = await page.locator('.desktop-pet').boundingBox()
  await page.screenshot({path:out+'/peek-detail.png',clip:{x:box.x-12,y:box.y-12,width:Math.min(1440-box.x+12,petBox.x+petBox.width-box.x+24),height:Math.min(1000-box.y+12,Math.max(box.height,petBox.y+petBox.height-box.y)+24)}})
  await page.keyboard.press('Escape')
  assert.equal(await peek.count(),0)
  assert.equal(await page.locator('.pet-toolbar button').first().evaluate(el=>el===document.activeElement),true)
  await openPeek()
  await page.locator('.masthead').click()
  assert.equal(await peek.count(),0,'outside click dismisses without a shade')
  await openPeek()
  await peek.getByRole('link',{name:'查看完整用量',exact:false}).click()
  await page.waitForURL('**/ai-usage')
  await page.locator('.usage-total strong').waitFor()
  assert.equal(await page.locator('.usage-peek,.pet-panel-shade').count(),0)
  assert.equal(await page.locator('.usage-page').count(),1,'route must resolve through both presentation maps')
  await page.screenshot({path:out+'/desktop-page.png'})
  await openPeek()
  await peek.getByRole('link',{name:'查看完整用量',exact:false}).click()
  await peek.waitFor({state:'detached'})
  assert.equal(new URL(page.url()).pathname,'/ai-usage','opening the current report dismisses its peek')
  await openPeek()
  await page.locator('.pet-body').focus()
  await page.locator('.pet-toolbar').getByRole('button',{name:'模型设置',exact:true}).click()
  await page.waitForURL('**/models')
  assert.equal(await peek.count(),0,'successful pet shortcut navigation closes the quick view')
  await appRoute('/ai-usage')
  await page.locator('.usage-total strong').waitFor()
  await page.locator('.usage-task').first().click()
  await page.waitForURL('**/ai-usage?task=task-one')
  await page.locator('.usage-attempts li').waitFor()
  await page.reload()
  await page.locator('.usage-attempts li').waitFor()
  await page.screenshot({path:out+'/desktop-detail.png'})
  await page.getByRole('button',{name:'返回用量记录',exact:false}).click()
  await page.waitForURL('**/ai-usage')
  await page.goBack()
  await page.locator('.usage-attempts li').waitFor()
  await page.goForward()
  await page.locator('.usage-total strong').waitFor()
  detailFails = true
  await page.locator('.usage-task').first().click()
  await page.getByRole('alert').waitFor()
  detailFails = false
  await page.getByRole('button',{name:'重新读取',exact:true}).click()
  await page.locator('.usage-attempts li').waitFor()
  await page.getByRole('button',{name:'返回用量记录',exact:false}).click()
  for(const variant of ['empty','unknown','credits','failure']) {
    mode = variant
    await page.getByRole('button',{name:'刷新',exact:true}).click()
    if(variant==='empty') await page.getByText('这个时间范围还没有 AI 调用记录。',{exact:true}).waitFor()
    if(variant==='unknown') await page.locator('.usage-gap').waitFor()
    if(variant==='credits') {
      await page.locator('.usage-credits').waitFor()
      assert.match(await page.locator('.usage-credits').innerText(),/123,456,789,012,345,678\.0000000001234/)
      await openPeek()
      await peek.locator('strong.is-credit-amount').waitFor()
      assert.equal(await peek.locator('strong').innerText(),'123,456,789,012,345,678.0000000001234','credit-only peek shows actual spend without floating-point rounding')
      await page.screenshot({path:out+'/credits-peek.png'})
      await page.keyboard.press('Escape')
    }
    if(variant==='failure') await page.getByRole('alert').waitFor()
    await page.screenshot({path:out+`/${variant}.png`})
  }
  mode = 'normal'
  await page.getByRole('button',{name:'重新读取',exact:true}).click()
  await page.getByRole('alert').waitFor({state:'detached'})
  await page.setViewportSize({width:390,height:844})
  await page.evaluate(()=>localStorage.setItem('mirror.presentation-mode','mobile'))
  await page.reload()
  await page.locator('.usage-total strong').waitFor()
  assert.equal(await page.locator('.presentation-mode-mobile').count(),1,'mobile mode uses its own shell')
  assert.equal(await page.locator('.desktop-pet').count(),0)
  assert.ok(await page.locator('.usage-page').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'mobile report must not overflow horizontally')
  await page.screenshot({path:out+'/mobile-page.png'})
  await page.locator('.usage-task').first().click()
  await page.locator('.usage-attempts li').waitFor()
  assert.ok(await page.locator('.usage-detail').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await page.screenshot({path:out+'/mobile-detail.png'})
  for(const width of [320,768]) {
    await page.setViewportSize({width,height:844})
    await page.getByRole('button',{name:'返回用量记录',exact:false}).click()
    await page.locator('.usage-total strong').waitFor()
    assert.ok(await page.locator('.usage-page-content').evaluate(el=>el.scrollWidth<=el.clientWidth+1),`report fits ${width}px`)
    await page.locator('.usage-task').first().click()
    await page.locator('.usage-attempts li').waitFor()
    assert.ok(await page.locator('.usage-detail').evaluate(el=>el.scrollWidth<=el.clientWidth+1),`detail fits ${width}px`)
  }
  await appRoute('/models')
  await page.getByRole('button',{name:'AI 用量',exact:true}).click()
  await page.waitForURL('**/ai-usage')
  const guest = await browser.newContext()
  const guestPage = await guest.newPage()
  await guestPage.goto(base+'/ai-usage?task=task-one')
  await guestPage.waitForURL(url=>url.pathname==='/auth/login')
  assert.equal(new URL(guestPage.url()).searchParams.get('redirect'),'/ai-usage?task=task-one')
  await guest.close()
  assert.deepEqual(errors,[])
  assert.deepEqual(writes,[],'usage browsing and pet interaction must never call models or write business data')
  await writeFile(out+'/result.json',JSON.stringify({status:'passed',pageErrors:errors,modelCalls:0,nonGetRequests:writes,peekSize:box},null,2))
  console.log('AI usage quick view and full-page browser checks passed')
} catch(error) {
  await page.screenshot({path:out+'/failure.png'})
  await writeFile(out+'/failure.json',JSON.stringify({error:error.message,url:page.url(),errors},null,2))
  throw error
} finally {await browser.close()}
