// Controlled HTTP fixtures. No real account, key, model request, or database write.
// PLAYWRIGHT_MODULE=/absolute/path/to/playwright node tests/browser/ai-usage-pet.mjs
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.PET_UI_URL || 'http://127.0.0.1:5173'
const output = '.verify/usage-pet'
await mkdir(output,{recursive:true})
const browser = await chromium.launch({channel:'chrome',headless:true})
const context = await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'})
const page = await context.newPage()
const failures = [], queries = [], taskQueries = [], requests = []
page.on('pageerror', error => failures.push(error.message))
const old = {id:'old',scene:'record_analysis',label:'随记整理',provider:'deepseek',model:'cn:deepseek-v4.1-flash',status:'complete',startedAt:'2026-11-14T01:00:00Z',completedAt:'2026-11-14T01:00:05Z',updatedAt:'2026-11-14T01:00:05Z',inputTokens:34,outputTokens:16,totalTokens:50,requestCount:1,unknownCount:0,incompleteCount:0,activeCount:0,credits:[]}
let recent = [old], summaryTotal = 9000
const initializeFixture = () => {
  localStorage.setItem('mirror_token','fixture-token')
  localStorage.setItem('mirror_user',JSON.stringify({id:'pet-browser-fixture',username:'桌宠测试'}))
  localStorage.setItem('mirror.presentation-mode','desktop')
}
await context.addInitScript(initializeFixture)
const fixtureRoute = async route => {
  const url = new URL(route.request().url()), path = url.pathname.replace('/api','')
  requests.push(path)
  let data = []
  if (path === '/settings') data = {aiProvider:'anthropic',aiProtocol:'openai',aiModel:'cn:deepseek-v4.1-flash',aiApiKey:'masked',reviewMode:'manual',embeddingSource:'local',embeddingModel:'bge-m3'}
  else if (path === '/ai-usage/summary') { queries.push(Object.fromEntries(url.searchParams)); data = {inputTokens:7000,outputTokens:2000,totalTokens:summaryTotal,requestCount:14,taskCount:6,unknownCount:1,incompleteCount:1,activeCount:0,credits:[{channelKey:'a',channelName:'渠道 A',unit:'积分',amount:'123456789012345678.0000000001234'},{channelKey:'b',channelName:'渠道 B',unit:'点',amount:'0.42'}],timezone:'Asia/Shanghai',since:'2026-11-14T00:00:00Z'} }
  else if (path === '/ai-usage/tasks') { taskQueries.push(Object.fromEntries(url.searchParams)); data = url.searchParams.has('period') || url.searchParams.has('from') ? {items:[{...old,id:url.searchParams.has('before')?'page2':'page1'}],nextCursor:url.searchParams.has('before')?null:'next'} : {items:recent,nextCursor:null} }
  else if (path.startsWith('/ai-usage/tasks/')) data = {...old,id:path.split('/').at(-1),attempts:[{id:'attempt',status:'success',model:old.model,inputTokens:34,outputTokens:16,totalTokens:50,credits:null,usageState:'complete',latencyMs:120,httpStatus:200}]}
  else if (path === '/glossary') data = {pending:[],confirmed:[],dismissed:[]}
  else if (path === '/mirror/stats') data = {todo:{total:0,openItems:[]}}
  else if (path === '/ledger/brief') data = {expense:0,income:0,recovery:0,days:[]}
  await route.fulfill({json:{code:200,data}})
}
await context.route(url => url.pathname.startsWith('/api/'),fixtureRoute)
const pet = page.locator('.desktop-pet')
const appRoute = path => page.evaluate(path=>document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(path),path)
async function openToolbar(label) { await page.locator('.pet-body').focus(); await page.locator('.pet-toolbar').getByRole('button',{name:label,exact:true}).click() }
async function waitFor(getter,predicate,message) {
  const deadline = Date.now()+12000
  while(Date.now()<deadline) { const value = await getter(); if(predicate(value)) return value; await page.waitForTimeout(100) }
  assert.fail(message)
}
try {
  await page.goto(`${base}/models`)
  await pet.waitFor()
  assert.equal(await pet.getAttribute('data-character'),'deepseek')
  assert.equal(await page.locator('.pet-bubble').count(),0,'history baseline must stay silent')
  await page.locator('.pet-body').focus()
  const rail = await page.locator('.pet-toolbar').boundingBox()
  const body = await page.locator('.pet-body').boundingBox()
  assert.ok(rail.width <= 30, 'pet shortcuts must be individual small buttons in a side rail')
  assert.ok(rail.x + rail.width <= body.x || rail.x >= body.x + body.width, 'shortcuts must sit beside the portrait')
  assert.equal(await page.locator('.pet-toolbar button').count(),5)
  await page.locator('.pet-body').evaluate(el=>el.blur())
  await page.locator('.pet-body').hover()
  await page.screenshot({path:`${output}/compact-toolbar.png`})
  await page.screenshot({path:`${output}/compact-toolbar-detail.png`,clip:{x:body.x-42,y:body.y-4,width:180,height:180}})
  recent = [{...old,id:'dismiss-first',label:'关闭提示回归',completedAt:'2026-11-14T01:10:00Z'},old]
  await waitFor(()=>page.locator('.pet-bubble-content').count(),count=>count===1,'first completion bubble not shown')
  assert.equal(await page.locator('.pet-bubble-content b').innerText(),'关闭提示回归用量已记录','usage receipt must not claim the business operation completed')
  const bubbleBeforeHover = await page.locator('.pet-bubble').boundingBox()
  await page.locator('.pet-bubble-dismiss').hover()
  assert.equal((await page.locator('.pet-bubble').boundingBox()).y,bubbleBeforeHover.y,'hover must not move the bubble away from its close button')
  await page.locator('.pet-bubble-dismiss').click()
  assert.equal(await page.locator('.pet-bubble-content').count(),0,'manual close must dismiss while pointer hovers inside the bubble')
  recent = [{...old,id:'detail-first',label:'首次详情回归',completedAt:'2026-11-14T01:20:00Z'},...recent]
  await waitFor(()=>page.locator('.pet-bubble-content').count(),count=>count===1,'detail completion bubble not shown')
  await page.locator('.pet-bubble-content').click()
  await page.locator('.usage-attempts li').waitFor()
  await page.getByRole('button',{name:'返回用量记录',exact:false}).click()
  await waitFor(()=>page.locator('.usage-total strong').count(),count=>count===1,'first detail return must initialize overview')
  assert.equal(await page.locator('.usage-task').count(),1)
  await appRoute('/models')
  await page.locator('.model-heading').waitFor()
  await page.locator('.pet-body').click()
  assert.equal(await pet.getAttribute('data-expression'),'shy')
  assert.equal(await page.locator('.usage-peek').count(),0,'local interaction must not open usage')
  const before = await page.locator('.pet-body').boundingBox()
  await page.mouse.move(before.x+65,before.y+60)
  await page.mouse.down()
  await page.mouse.move(before.x-150,before.y-100,{steps:5})
  await page.mouse.up()
  const position = JSON.parse(await page.evaluate(()=>localStorage.getItem('mirror.pet.preferences.pet-browser-fixture'))).position
  assert.ok(position.x>=12 && position.y>=12,'drag must persist clamped position')
  const current = await page.locator('.pet-body').boundingBox()
  await page.mouse.move(current.x+65,current.y+60)
  await page.mouse.down()
  await page.mouse.move(current.x+65,2,{steps:5})
  await page.mouse.up()
  await page.locator('.pet-body').click()
  await page.locator('.pet-body').focus()
  for (const selector of ['.pet-toolbar','.pet-bubble']) {
    const box = await page.locator(selector).boundingBox()
    assert.ok(box.y >= 0 && box.y + box.height <= 1000, `${selector} must stay on screen at the top edge`)
  }
  const topRail = await page.locator('.pet-toolbar').boundingBox()
  const topBubble = await page.locator('.pet-bubble').boundingBox()
  assert.ok(topRail.x + topRail.width <= topBubble.x || topBubble.x + topBubble.width <= topRail.x, 'top-edge bubble must leave shortcuts clear')
  await openToolbar('换角色')
  for (const id of ['deepseek','gemini','claude','gpt','grok','glm','kimi','qwen']) {
    const name = {deepseek:'DeepSeek',gemini:'Gemini',claude:'Claude',gpt:'GPT',grok:'Grok',glm:'GLM',kimi:'Kimi',qwen:'Qwen'}[id]
    await page.locator('.pet-choices').getByRole('button',{name,exact:true}).click()
    assert.equal(await pet.getAttribute('data-character'),id)
    if (id!=='qwen') await openToolbar('换角色')
  }
  await openToolbar('用量')
  await page.getByRole('region',{name:'AI 用量速览'}).waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.pet-toolbar button').first().evaluate(el=>el===document.activeElement),true,'Escape returns quick-view focus')
  await openToolbar('用量')
  await page.getByRole('link',{name:'查看完整用量',exact:false}).click()
  await page.waitForURL('**/ai-usage')
  await page.locator('.usage-total strong').waitFor()
  assert.equal(await page.locator('.usage-total strong').innerText(),'9,000')
  assert.match(await page.locator('.usage-credits').innerText(),/123,456,789,012,345,678\.0000000001234/)
  assert.match(await page.locator('.usage-gap').innerText(),/缺失部分没有按 0/)
  await page.locator('.usage-filters summary').click()
  await page.getByLabel('模型厂商',{exact:true}).selectOption({label:'Claude'})
  await page.getByRole('button',{name:'加载更多记录',exact:true}).click()
  assert.deepEqual(taskQueries.at(-1),{period:'today',limit:'30',before:'next'},'unsubmitted provider draft must not change the cursor query')
  await page.getByLabel('模型厂商',{exact:true}).selectOption('')
  await page.locator('.usage-filters summary').click()
  assert.equal(await page.locator('.usage-task').count(),2)
  assert.equal(await page.locator('.usage-total strong').innerText(),'9,000','pagination must not recalculate server totals')
  await page.locator('.usage-task').first().click()
  await page.locator('.usage-attempts li').waitFor()
  assert.match(await page.locator('.usage-attempts').innerText(),/34[\s\S]*16[\s\S]*50/)
  await page.getByRole('button',{name:'返回用量记录',exact:false}).click()
  await page.getByRole('button',{name:'日期范围',exact:true}).click()
  await page.getByLabel('开始日期',{exact:true}).fill('2026-11-01')
  await page.getByLabel('结束日期',{exact:true}).fill('2026-11-14')
  await page.getByRole('button',{name:'查询',exact:true}).click()
  await page.locator('.usage-filters summary').click()
  await page.getByLabel('功能',{exact:true}).selectOption('chat')
  await page.getByLabel('模型厂商',{exact:true}).selectOption('deepseek')
  await page.getByLabel('模型名称',{exact:true}).fill('cn:deepseek-v4.1-flash')
  await page.getByRole('button',{name:'应用筛选',exact:true}).click()
  await waitFor(()=>Promise.resolve(queries), list=>list.some(q=>q.from==='2026-11-01'&&q.to==='2026-11-14'&&q.scene==='chat'&&q.provider==='deepseek'&&q.model===old.model),'server filters not sent')
  for (const [label,provider] of [['Claude','anthropic'],['GPT','openai'],['GLM','zhipu'],['Kimi','moonshot']]) {
    const before = queries.length
    await page.getByLabel('模型厂商',{exact:true}).selectOption({label})
    await page.getByRole('button',{name:'应用筛选',exact:true}).click()
    await waitFor(()=>Promise.resolve(queries.length), count=>count>before,`${label} filter request not sent`)
    assert.equal(queries.at(-1).provider,provider,`${label} summary filter must use normalized provider ID`)
    assert.equal(taskQueries.at(-1).provider,provider,`${label} task filter must use normalized provider ID`)
  }
  await page.screenshot({path:`${output}/desktop-usage.png`})
  assert.equal(await page.locator('[aria-modal="true"],.pet-panel-shade').count(),0,'full report is a normal page')
  await openToolbar('模型设置')
  await page.getByRole('button',{name:'新建配置',exact:false}).click()
  await page.getByLabel('配置名称',{exact:false}).fill('保留我的草稿')
  await openToolbar('用量')
  page.once('dialog', dialog=>dialog.dismiss())
  await page.getByRole('link',{name:'查看完整用量',exact:false}).click()
  assert.equal(new URL(page.url()).pathname,'/models','quick view navigation respects dirty draft guard')
  assert.equal(await page.locator('.usage-peek').count(),1,'rejected navigation keeps quick view available')
  await page.keyboard.press('Escape')
  page.once('dialog', dialog=>dialog.dismiss())
  await openToolbar('账本')
  assert.equal(new URL(page.url()).pathname,'/models','pet route must respect dirty-draft guard')
  page.once('dialog', dialog=>dialog.accept())
  await openToolbar('账本')
  await page.waitForURL('**/ledger')
  await openToolbar('模型设置')
  await page.waitForURL('**/models')
  await openToolbar('收起')
  assert.equal(await pet.count(),0)
  await page.getByRole('button',{name:'显示桌宠',exact:true}).click()
  await pet.waitFor()
  const second = await context.newPage()
  await second.goto(`${base}/models`)
  await second.locator('.desktop-pet').waitFor()
  await page.waitForTimeout(300)
  recent = [{...old,id:'fresh',label:'本次新任务',model:'gpt-5',completedAt:'2026-11-14T02:00:00Z'},old]
  summaryTotal = 9050
  await waitFor(async()=>await page.locator('.pet-bubble-content').count()+await second.locator('.pet-bubble-content').count(),count=>count===1,'one tab must notify one completed task')
  assert.equal(await pet.getAttribute('data-character'),'qwen','manual lock survives actual model change')
  await page.screenshot({path:`${output}/desktop-pet.png`})
  await second.close()
  if (await page.locator('.pet-bubble-dismiss').count()) await page.locator('.pet-bubble-dismiss').click()
  await page.evaluate(() => { const dialog = document.createElement('dialog'); dialog.id = 'fixture-modal'; document.body.append(dialog); dialog.showModal() })
  await waitFor(()=>pet.count(),count=>count===0,'real modal must hide pet DOM and suspend notifications')
  recent = [{...old,id:'modal-completion',label:'弹窗期间完成',completedAt:'2026-11-14T02:10:00Z'},...recent]
  const pausedPolls = taskQueries.length
  await page.waitForTimeout(8500)
  assert.equal(taskQueries.length,pausedPolls,'temporary modal pauses polling')
  assert.equal(await page.locator('.pet-bubble').count(),0,'notifications must not overlay a native modal')
  await page.evaluate(()=>document.querySelector('#fixture-modal').remove())
  await pet.waitFor()
  await waitFor(()=>page.locator('.pet-bubble-content b').allTextContents(),labels=>labels.includes('弹窗期间完成用量已记录'),'completion during visible modal must notify after close')
  await page.locator('.pet-bubble-content').hover()
  await page.evaluate(() => { const dialog = document.createElement('dialog'); dialog.id = 'fixture-modal'; document.body.append(dialog); dialog.showModal() })
  await waitFor(()=>pet.count(),count=>count===0,'interrupted bubble must hide with modal')
  await page.evaluate(()=>document.querySelector('#fixture-modal').remove())
  await waitFor(()=>page.locator('.pet-bubble-content b').allTextContents(),labels=>labels.includes('弹窗期间完成用量已记录'),'unread interrupted bubble must resume after close')
  await page.locator('.pet-bubble-content').click()
  await page.locator('.usage-attempts li').waitFor()
  await appRoute('/models')
  await page.locator('.model-heading').waitFor()
  assert.equal(await page.locator('.pet-bubble-content').count(),0,'opening detail consumes the current bubble')
  const resumedPolls = taskQueries.length
  await waitFor(()=>Promise.resolve(taskQueries.length),count=>count>resumedPolls,'deduplication requires a later poll')
  assert.equal(await page.locator('.pet-bubble-content').count(),0,'completed task must not alert again after viewing detail')
  for (const [toolbar,selector,label] of [['换角色','.pet-appearance','角色选择期间完成'],['用量','.usage-peek','用量面板期间完成']]) {
    await openToolbar(toolbar)
    await page.locator(selector).waitFor()
    recent = [{...old,id:`own-panel-${toolbar}`,label,completedAt:'2026-11-14T02:20:00Z'},...recent]
    assert.equal(await page.locator('.pet-bubble').count(),0,'own panel must suppress notifications while open')
    await page.keyboard.press('Escape')
    await waitFor(()=>page.locator('.pet-bubble-content b').allTextContents(),labels=>labels.includes(`${label}用量已记录`),'own panel close must retain the task baseline')
    await page.locator('.pet-bubble-dismiss').click()
  }
  await page.setViewportSize({width:390,height:844})
  await waitFor(()=>pet.count(),count=>count===0,'forced desktop on phone must remove pet DOM')
  assert.equal(await page.locator('.pet-body,.usage-peek,.pet-appearance').count(),0)
  await page.screenshot({path:`${output}/forced-desktop-phone.png`})
  const touchContext = await browser.newContext({viewport:{width:1024,height:768},isMobile:true,hasTouch:true})
  await touchContext.addInitScript(initializeFixture)
  await touchContext.route(url=>url.pathname.startsWith('/api/'),fixtureRoute)
  const touchPage = await touchContext.newPage()
  await touchPage.goto(`${base}/models`)
  await touchPage.getByRole('heading',{name:'我的配置',exact:true}).waitFor()
  assert.equal(await touchPage.locator('.desktop-pet,.usage-peek,.pet-appearance').count(),0,'wide touch device forcing desktop has no pet')
  await touchContext.close()
  assert.deepEqual(failures,[])
  await writeFile(`${output}/result.json`,JSON.stringify({status:'passed',fixtures:true,queries,taskQueries,requestCount:requests.length},null,2))
  console.log('Usage pet browser fixture checks passed')
} catch (error) {
  await page.screenshot({path:`${output}/failure.png`})
  await writeFile(`${output}/failure.json`,JSON.stringify({error:error.message,pageErrors:failures,url:page.url(),text:(await page.locator('body').innerText()).slice(0,12000),requests},null,2))
  throw error
} finally { await browser.close() }
