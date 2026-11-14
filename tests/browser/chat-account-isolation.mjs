// Existing synthetic debug accounts only. Reads chat history; never calls a model.
// MIRROR_ACCOUNT_TEST_PASSWORD=... PLAYWRIGHT_MODULE=... node tests/browser/chat-account-isolation.mjs
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.MIRROR_UI_URL || 'http://127.0.0.1:5173'
const password = process.env.MIRROR_ACCOUNT_TEST_PASSWORD
if (!password) throw new Error('Provide the synthetic debug account password through the environment')
const out = '.verify/chat-account-isolation'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
const page = await context.newPage()
const errors = [], modelRequests = []
page.on('pageerror', error => errors.push(error.message))
page.on('request', request => {
  if (request.method() === 'POST' && /\/mirror\/chat(?:\?|$)|\/test-ai/.test(request.url())) modelRequests.push(request.url())
})
page.on('dialog', dialog => dialog.accept())
async function navigate(path) {
  await page.evaluate(path => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(path), path)
}
async function login(username) {
  await page.locator('#auth-username').fill(username)
  await page.locator('#auth-password').fill(password)
  await page.locator('form button[type=submit]').click()
  await page.waitForFunction(() => !location.pathname.startsWith('/auth'))
  await navigate('/chat')
  await page.locator('.chat-input-bar textarea').waitFor()
}
async function state() {
  return page.evaluate(() => {
    const chat = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('chat')
    return { messages: chat.messages.map(m => m.content), draft: chat.draft, sessions: chat.sessions.map(s => s.id), today: chat.todaySession?.id ?? null, session: chat.activeSessionId, sending: chat.sending }
  })
}
async function waitRestored() {
  await page.waitForFunction(() => {
    const chat = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('chat')
    return chat.todaySessionLoaded && !chat.historyLoading && !chat.sessionsLoading
  })
}
try {
  await page.goto(base + '/auth/login?redirect=/chat')
  await page.evaluate(() => { window.accountIsolationBoot = crypto.randomUUID(); localStorage.setItem('mirror.presentation-mode', 'desktop') })
  const boot = await page.evaluate(() => window.accountIsolationBoot)
  await login('pet_review_20261114'); await waitRestored()
  await page.waitForFunction(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('chat')?.messages.length > 0)
  const a = await state()
  assert.ok(a.messages.length > 0, 'account A must have real existing chat history')
  await page.locator('.chat-input-bar textarea').fill('private unsent A draft')
  await navigate('/settings')
  await page.getByRole('button', { name: '退出', exact: true }).click()
  await page.locator('#auth-username').waitFor()
  const loggedOut = await state()
  assert.deepEqual(loggedOut.messages, []); assert.equal(loggedOut.draft, ''); assert.equal(loggedOut.session, null)
  await login('pet_isolation_20261114'); await waitRestored()
  const b = await state()
  assert.deepEqual(b.messages, []); assert.equal(b.draft, ''); assert.equal(b.session, null)
  assert.ok(!b.sessions.some(id => a.sessions.includes(id)))
  const tokenB = await page.evaluate(() => localStorage.getItem('mirror_token'))
  const denied = await context.request.get(base + '/api/mirror/sessions/' + a.session, { headers: { Authorization: 'Bearer ' + tokenB } })
  const deniedBody = await denied.json()
  assert.notEqual(deniedBody.code, 200, 'backend must reject account B reading account A history')
  assert.ok(!deniedBody.data?.messages?.length, 'rejected history response must not contain messages')
  await page.screenshot({ path: out + '/account-b-empty.png' })
  // A pending send must not resurrect its draft from the old view after login B.
  let releaseToday, intercepted, holdNext = true
  const held = new Promise(resolve => { intercepted = resolve })
  await page.route('**/api/mirror/sessions/today', async route => {
    if (!holdNext) return route.continue()
    holdNext = false
    intercepted()
    await new Promise(resolve => { releaseToday = async () => { await route.fulfill({ json: { code: 200, data: { session: null } } }); resolve() } })
  })
  await page.locator('.chat-input-bar textarea').fill('private pending old-account draft')
  await page.locator('.chat-input-bar textarea').press('Enter'); await held
  await page.evaluate(async () => {
    const app = document.querySelector('#app').__vue_app__.config.globalProperties
    app.$pinia._s.get('auth').logout()
    await app.$router.push('/auth/login?redirect=/chat')
  })
  await login('pet_review_20261114'); await waitRestored()
  await page.waitForFunction(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('chat')?.messages.length > 0)
  await releaseToday()
  await page.unroute('**/api/mirror/sessions/today')
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const restored = await state()
  assert.equal(restored.draft, '', 'late completion must not restore a previous account draft')
  assert.deepEqual(restored.messages, a.messages)
  assert.equal(await page.evaluate(() => window.accountIsolationBoot), boot, 'all switches use the same SPA without reload')
  assert.deepEqual(modelRequests, [], 'this acceptance must not call any model')
  assert.deepEqual(errors, [])
  await page.screenshot({ path: out + '/account-a-restored.png' })
  const result = { passed: true, realApi: true, sameSpa: true, logoutCleared: true, accountBEmpty: true, accountARestored: true, backendHistoryIsolated: true, delayedTodayFixture: true, pendingDraftDiscarded: true, modelRequests: 0, pageErrors: errors }
  await writeFile(out + '/result.json', JSON.stringify(result, null, 2)); console.log(JSON.stringify(result))
} catch (error) {
  await page.screenshot({ path: out + '/failure.png' }).catch(() => {})
  throw error
} finally { await browser.close() }
