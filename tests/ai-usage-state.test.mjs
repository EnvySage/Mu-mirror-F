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

test('offline suspension discards an in-flight poll and seeds the resumed history', async () => {
  const delayed = deferred()
  let recent = [{id:'old',status:'complete',completed_at:'one'}], delay = false
  const state = createAiUsageState({api:{summary:async()=>({total_tokens:50}),tasks:()=>delay ? delayed.promise : Promise.resolve({items:recent})}})
  state.setAccount('alice')
  await state.poll()
  delay = true
  const pending = state.poll()
  state.suspend()
  recent = [{id:'offline',status:'complete',completed_at:'two'},...recent]
  delay = false
  const resumed = state.poll({seed:true})
  assert.notEqual(resumed,pending,'resume must start a new poll instead of waiting for stale I/O')
  await resumed
  delayed.resolve({items:[{id:'stale',status:'complete',completed_at:'three'}]})
  await pending
  assert.equal(state.data.recent[0].id,'offline','old poll cannot replace the resumed snapshot')
  assert.equal(state.data.notifications.length,0,'offline history must stay silent')
  recent = [{id:'online',status:'complete',completed_at:'four'},...recent]
  await state.poll()
  assert.deepEqual(state.data.notifications.map(task=>task.id),['online'])
})

test('a delayed notification claim cannot cross suspension or account change', async () => {
  let recent = [{id:'old',status:'complete',completed_at:'one'}], queued, writes = 0
  const state = createAiUsageState({api:{summary:async()=>({total_tokens:50}),tasks:async()=>({items:recent})},write:()=>{writes++}})
  state.setAccount('alice')
  await state.poll()
  recent = [{id:'fresh',status:'complete',completed_at:'two'},...recent]
  const claimReady = deferred(), release = deferred()
  const pending = state.poll({claim:async callback=>{queued=callback;claimReady.resolve();await release.promise;callback()}})
  await claimReady.promise
  state.suspend()
  const writesBefore = writes
  queued()
  assert.equal(writes,writesBefore,'invalidated lock callback must not mark any task as seen')
  assert.equal(state.data.notifications.length,0,'queued lock callback must be invalid after suspension')
  state.setAccount('bob')
  await state.poll()
  release.resolve()
  await pending
  assert.equal(state.data.notifications.length,0,'old account claim must not notify the new account')
})

test('cursor pagination stays bound to the last successful filter query until Apply', async () => {
  const pages = []
  const state = createAiUsageState({api:{summary:async()=>({total_tokens:100}),tasks:async query=>{pages.push(query);return {items:[],next_cursor:query.before?null:'cursor-today'} }}})
  state.setAccount('alice')
  await state.loadPanel()
  state.data.filters.provider = 'claude'
  state.data.filters.period = 'custom'
  state.data.filters.from = 'invalid unsubmitted date'
  await state.loadMore()
  assert.deepEqual(pages[1],{period:'today',limit:30,before:'cursor-today'})
  state.data.filters.period = 'month'
  await state.loadPanel()
  await state.loadMore()
  assert.deepEqual(pages.at(-1),{period:'month',provider:'claude',limit:30,before:'cursor-today'})
})

test('route detail reads preserve overview and never open the quick view', async () => {
  let summaries = 0
  const state = createAiUsageState({api:{summary:async()=>{summaries++;return {total_tokens:50}},tasks:async()=>({items:[{id:'task'}]}),detail:async id=>({id,attempts:[]})}})
  state.setAccount('alice')
  await state.loadPanel()
  await state.openDetail('task')
  assert.equal(state.data.panelOpen,false)
  assert.equal(state.data.detail.id,'task')
  state.clearDetail()
  assert.equal(state.data.detail,null)
  assert.equal(state.data.summary.total_tokens,50)
  assert.equal(state.data.tasks[0].id,'task')
  assert.equal(summaries,1,'detail navigation keeps the already-loaded summary')
})

test('late details cannot replace a newer route, revive a departed page or cross accounts', async () => {
  const first = deferred(), leaving = deferred(), previousAccount = deferred()
  const responses = [first.promise,Promise.resolve({id:'new'}),leaving.promise,previousAccount.promise,Promise.resolve({id:'bob'})]
  const state = createAiUsageState({api:{detail:()=>responses.shift()}})
  state.setAccount('alice')
  const old = state.openDetail('old')
  await state.openDetail('new')
  first.resolve({id:'old'})
  await old
  assert.equal(state.data.detail.id,'new')
  const departed = state.openDetail('departed')
  state.clearDetail()
  leaving.resolve({id:'departed'})
  await departed
  assert.equal(state.data.detail,null)
  const alice = state.openDetail('alice')
  state.setAccount('bob')
  await state.openDetail('bob')
  previousAccount.resolve({id:'alice'})
  await alice
  assert.equal(state.data.detail.id,'bob')
  assert.equal(state.data.panelOpen,false)
})
