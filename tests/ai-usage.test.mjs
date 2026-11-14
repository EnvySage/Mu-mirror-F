import test from 'node:test'
import assert from 'node:assert/strict'
import { PETS, identifyPet, resolvePet, petFrameStyle } from '../src/utils/petCatalog.js'
import { formatCredits, usageCaption, usageQuery, createCompletionTracker, clampPetPosition, createPetDrag, PET_ROUTES, canMountPet } from '../src/utils/aiUsage.js'

test('manufacturer follows actual model, then requested model, then explicit manufacturer', () => {
  for (const [model, expected] of [['cn:deepseek-v4.1-flash','deepseek'], ['google/gemini-3-pro','gemini'], ['anthropic/claude-sonnet','claude'], ['openai/gpt-5','gpt'], ['xai/grok-4','grok'], ['zhipu/glm-4.6','glm'], ['moonshot/kimi-k2','kimi'], ['alibaba/qwen3','qwen']]) assert.equal(identifyPet(model), expected)
  assert.equal(resolvePet({ model: 'gpt-5', requested_model: 'claude', provider: 'deepseek' }), 'gpt')
  assert.equal(resolvePet({ model: 'proxy-alias', requested_model: 'cn:deepseek-v4.1-flash', provider: 'openai' }), 'deepseek')
  assert.equal(resolvePet({ model: 'proxy-alias', provider: 'anthropic' }), 'claude')
  assert.equal(resolvePet({ model: 'proxy-alias', protocol: 'openai' }), 'deepseek')
  assert.equal(resolvePet({ model: 'gpt-5' }, 'kimi'), 'kimi')
  assert.equal(resolvePet({}, 'invalid'), 'deepseek')
  assert.deepEqual(PETS.map(p => p.id), ['deepseek','gemini','claude','gpt','grok','glm','kimi','qwen'])
  assert.equal(petFrameStyle('deepseek', 'sleep').backgroundPosition, '100% 100%')
})

test('decimal credits retain exact digits, and missing usage never becomes zero', () => {
  assert.equal(formatCredits('123456789012345678.000000000123400'), '123,456,789,012,345,678.0000000001234')
  assert.equal(formatCredits('0.000'), '0')
  for (const value of [null, '', 'NaN', '1e9', -1, 'Infinity']) assert.equal(formatCredits(value), '未知')
  assert.equal(usageCaption({ total_tokens: null, request_count: 1, unknown_count: 1 }), '接口未返回可识别用量')
  assert.equal(usageCaption({ total_tokens: 0, request_count: 1, unknown_count: 0 }), '0 Token')
  assert.match(usageCaption({ total_tokens: 860, unknown_count: 1 }), /已知 860 Token.*1 次用量未知/)
  assert.match(usageCaption({ total_tokens: null, incomplete_count: 1 }), /统计不完整/)
  assert.equal(usageCaption({ total_tokens: null, request_count: 0 }), '本次未调用模型')
  assert.equal(usageCaption({ total_tokens: null, request_count: 1, credits: [{ amount: '0.42', unit: '积分', channel_name: 'A' }] }), 'A 0.42 积分')
  assert.equal(usageCaption({ total_tokens: 0, request_count: 1, unknown_count:0, credits: [{ amount:'0.125',unit:'积分',channel_name:'A' }] }), 'A 0.125 积分')
  assert.equal(usageCaption({ total_tokens: 0, request_count: 0, unknown_count:0 }), '本次未调用模型')
})

test('filters are sent to both aggregate and page endpoints without local totals', () => {
  assert.deepEqual(usageQuery({ period:'custom', from:'2026-11-01', to:'2026-11-14', scene:'chat', provider:'deepseek', model:'cn:deepseek-v4.1-flash' }), { from:'2026-11-01', to:'2026-11-14', scene:'chat', provider:'deepseek', model:'cn:deepseek-v4.1-flash' })
  assert.throws(() => usageQuery({ period:'custom', from:'2026-11-14', to:'2026-11-01' }), /日期/)
  assert.deepEqual(usageQuery({ period:'today', scene:'', provider:'', model:'' }), { period:'today' })
})

test('completion baseline, replay, paused return and account switch do not storm', () => {
  const storage = new Map()
  const tracker = createCompletionTracker({ read:key => storage.get(key), write:(key,value) => storage.set(key,value) })
  const task = (id, status='complete', at='2026-11-14T00:00:00Z') => ({ id, status, completed_at: at })
  assert.deepEqual(tracker.accept('alice',[task('old')]), [])
  assert.deepEqual(tracker.accept('alice',[task('fresh'),task('old')]).map(t=>t.id), ['fresh'])
  assert.deepEqual(tracker.accept('alice',[task('fresh')]), [])
  assert.deepEqual(tracker.accept('alice',[task('offline')], { seed:true }), [])
  assert.deepEqual(tracker.accept('bob',[task('alice-history')]), [])
  assert.deepEqual(tracker.accept('alice',[task('alice-history'),task('offline')]), [])
  tracker.accept('alice',[task('running','running')])
  assert.deepEqual(tracker.accept('alice',[task('running')]).map(t=>t.id), ['running'])
  const otherTab = createCompletionTracker({ read:key => storage.get(key), write:(key,value) => storage.set(key,value) })
  otherTab.accept('alice', [])
  assert.deepEqual(otherTab.accept('alice',[task('running')]), [])
  assert.deepEqual(tracker.accept('alice',[task('running','complete','2026-11-14T01:00:00Z')]).map(t=>t.id), ['running'])
})

test('drag bounds use actual viewport and suppress interaction after pointer movement', () => {
  assert.deepEqual(clampPetPosition({x:-300,y:1000}, {width:1000,height:600}), {x:12,y:416})
  const drag = createPetDrag({ x:800, y:400 }, { x:900, y:500 })
  assert.deepEqual(drag.move({x:903,y:501}, {width:1000,height:600}), {position:{x:800,y:400}, moved:false})
  assert.equal(drag.move({x:1100,y:700}, {width:1000,height:600}).moved, true)
  assert.equal(drag.finish().click, false)
  assert.equal(createPetDrag({x:10,y:10},{x:20,y:20}).finish().click,true)
  assert.equal(canMountPet('desktop', 390), false)
  assert.equal(canMountPet('mobile',1440),false)
  assert.equal(canMountPet('desktop',900),true)
  assert.equal(canMountPet('desktop',1440,false),false)
  assert.deepEqual(PET_ROUTES, { ledger:'/ledger', models:'/models' })
})

test('restricted browser storage still deduplicates completion replays in memory', () => {
  const tracker = createCompletionTracker({read:()=>{throw Error('restricted')},write:()=>{throw Error('restricted')}})
  tracker.accept('alice',[])
  const result = {id:'new',status:'complete',completed_at:'one'}
  assert.equal(tracker.accept('alice',[result]).length,1)
  assert.equal(tracker.accept('alice',[result]).length,0)
})

test('pending usage waits for receipts instead of claiming no model was called', () => {
  assert.equal(usageCaption({status:'running',active_count:1,total_tokens:0,request_count:0}), '正在处理中，用量待回传')
  assert.equal(usageCaption({status:'running',active_count:1,total_tokens:50,request_count:1}), '已知 50 Token，仍在处理中')
  assert.equal(usageCaption({status:'complete',active_count:0,total_tokens:0,request_count:0}), '本次未调用模型')
})
