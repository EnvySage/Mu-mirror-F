import test from 'node:test'
import assert from 'node:assert/strict'
import { createAiUsageState } from '../src/utils/aiUsageState.js'

const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done }); return { promise, resolve } }
test('server totals stay independent of task pagination and failed refresh retains evidence', async () => {
  const calls = []
  let fail = false
  const api = { summary:async query => { calls.push(query); if (fail) throw Error('离线'); return {total_tokens:9000,task_count:18} }, tasks:async query => ({items:[{id:query.before ? 'page2':'page1',total_tokens:10}],next_cursor:query.before ? null:'next'}), detail:async id => ({id,attempts:[]}) }
  const state = createAiUsageState({api})
  state.setAccount('alice')
  await state.loadPanel()
  await state.loadMore()
  assert.equal(state.data.summary.total_tokens,9000)
  assert.equal(state.data.tasks.length,2)
  fail = true
  await state.loadPanel()
  assert.equal(state.data.summary.total_tokens,9000)
  assert.match(state.data.error,/离线/)
  assert.equal(calls[0].period,'today')
})

test('old-account responses cannot replace the active account', async () => {
  const old = deferred()
  let call = 0
  const state = createAiUsageState({api:{ summary:() => ++call === 1 ? old.promise : Promise.resolve({total_tokens:22}), tasks:async()=>({items:[],next_cursor:null}), detail:async id=>({id}) }})
  state.setAccount('alice')
  const pending = state.loadPanel()
  state.setAccount('bob')
  await state.loadPanel()
  old.resolve({total_tokens:999})
  await pending
  assert.equal(state.data.summary.total_tokens,22)
  assert.equal(state.data.loading,false)
})

test('obsolete period responses cannot overwrite the selected period', async () => {
  const old = deferred()
  let call = 0
  const state = createAiUsageState({api:{summary:()=>++call===1?old.promise:Promise.resolve({total_tokens:88}),tasks:async()=>({items:[],next_cursor:null})}})
  state.setAccount('alice')
  const first = state.loadPanel()
  state.data.filters.period = 'all'
  await state.loadPanel()
  old.resolve({total_tokens:10})
  await first
  assert.equal(state.data.summary.total_tokens,88)
})

test('poll baselines historical tasks then notifies new results without incrementing totals', async () => {
  const storage = new Map()
  const initial = {id:'old',status:'complete',completed_at:'one',total_tokens:50}
  let recent = [initial], total = 50
  const state = createAiUsageState({api:{summary:async()=>({total_tokens:total}),tasks:async()=>({items:recent})},read:key=>storage.get(key),write:(key,value)=>storage.set(key,value)})
  state.setAccount('alice')
  await state.poll()
  assert.equal(state.data.notifications.length,0)
  const fresh = {id:'fresh',status:'partial',completed_at:'two',total_tokens:20,unknown_count:1}
  recent = [fresh,initial]; total = 70
  await state.poll()
  await state.poll()
  assert.equal(state.data.notifications.length,1)
  assert.equal(state.data.notifications[0].unknown_count,1)
  assert.equal(state.data.liveSummary.total_tokens,70)
  state.suspend()
  recent = [{id:'offline',status:'complete',completed_at:'three'},...recent]
  await state.poll()
  assert.equal(state.data.notifications.length,0)
})

test('manual character and hidden preference restore per account without leaking panel/detail', async () => {
  const storage = new Map()
  const state = createAiUsageState({api:{}, read:key=>storage.get(key),write:(key,value)=>storage.set(key,value)})
  state.setAccount('alice')
  state.setPreference({character:'kimi',hidden:true})
  state.data.panelOpen = true
  state.data.detail = {id:'private'}
  state.setAccount('bob')
  assert.equal(state.data.preferences.character,'auto')
  assert.equal(state.data.preferences.hidden,false)
  assert.equal(state.data.panelOpen,false)
  assert.equal(state.data.detail,null)
  state.setAccount('alice')
  assert.equal(state.data.preferences.character,'kimi')
  assert.equal(state.data.preferences.hidden,true)
})
