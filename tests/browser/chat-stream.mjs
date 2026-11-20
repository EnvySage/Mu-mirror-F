// Exercises the normal frontend with a local response stream and synthetic history.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.MIRROR_UI_URL || 'http://127.0.0.1:5198'
const out = process.env.MIRROR_CHAT_SCREENSHOTS || '.verify/chat-stream'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
page.setDefaultTimeout(8000)
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', message => {
  if (message.type() === 'warning' && message.text().includes('[Vue warn]')) errors.push(message.text())
})

try {
  await page.addInitScript(() => {
    localStorage.setItem('mirror_token', 'stream-fixture')
    localStorage.setItem('mirror_user', JSON.stringify({ id: 'stream-fixture', username: '对话演示' }))
    window.chatPosts = []
    const fetchOriginal = window.fetch.bind(window)
    window.fetch = (url, options) => {
      if (url !== '/api/mirror/chat') return fetchOriginal(url, options)
      const request = JSON.parse(options.body)
      window.chatPosts.push(request)
      const encoder = new TextEncoder()
      const frame = (event, data) => encoder.encode('event: ' + event + '\r\ndata: ' + JSON.stringify(data) + '\r\n\r\n')
      const second = request.question === '第二条测试消息'
      const meta = { sessionId: request.sessionId, runId: second ? 'second-run' : 'first-run', sourceMessageId: second ? 6 : 4 }
      const body = second ? '第二轮回复。' : '记录 [1]，代码 ' + String.fromCharCode(96) + '[1]' + String.fromCharCode(96) + '。\n\n'
        + '这段长回复应在结束后继续显示。'.repeat(90)
      const delta = frame('delta', { content: body })
      const firstMultibyte = delta.findIndex(byte => byte > 127)
      const chunks = [
        frame('meta', meta),
        delta.subarray(0, firstMultibyte + 1),
        delta.subarray(firstMultibyte + 1),
        frame('sources', [{ n: 1, record_id: 8, quote: '示例证据' }]),
      ]
      if (window.chatPosts.length > 1) chunks.push(frame('done', { ...meta, status: 'completed', assistantMessageId: second ? 7 : 5 }))
      return Promise.resolve(new Response(new ReadableStream({
        async pull(controller) {
          const chunk = chunks.shift()
          if (!chunk) { controller.close(); return }
          await new Promise(resolve => setTimeout(resolve, 50))
          controller.enqueue(chunk)
        },
      }), { headers: { 'Content-Type': 'text/event-stream' } }))
    }
  })

  let deleteCount = 0, resolveCount = 0
  let savedMessages = []
  const today = { id: 'today-fixture', title: '今天的会话' }
  const earlier = { id: 'previous-fixture', title: '之前的会话' }
  await page.route(url => url.pathname.startsWith('/api/'), async route => {
    const path = new URL(route.request().url()).pathname
    const method = route.request().method()
    let data = []
    if (path === '/api/mirror/sessions/today') {
      if (method === 'POST') resolveCount += 1
      data = { session: resolveCount ? today : null }
    } else if (path === '/api/mirror/sessions') data = [...(resolveCount ? [today] : []), ...(deleteCount ? [] : [earlier])]
    else if (path === '/api/mirror/sessions/' + today.id) data = { id: today.id, actions: [], messages: savedMessages }
    else if (path === '/api/mirror/sessions/' + earlier.id) {
      if (method === 'DELETE') deleteCount += 1
      else data = { id: earlier.id, actions: [], messages: [
        { role: 'assistant', content: '历史内容' },
        { id: 18, role: 'user', content: '历史提问' },
        { id: 19, role: 'assistant', content: '历史回复' },
      ] }
    } else if (path === '/api/settings') data = {}
    else if (path === '/api/records') data = { records: [], total: 0 }
    await route.fulfill({ json: { code: 200, data } })
  })

  await page.goto(base + '/chat')
  const composer = page.getByRole('textbox', { name: '对话内容' })
  const bubbles = page.locator('.chat-messages > .chat-msg')
  async function assertMessages(expected) {
    const actual = await bubbles.evaluateAll(elements => elements.map(element => ({
      role: element.classList.contains('chat-msg-user') ? 'user' : 'assistant',
      text: element.querySelector('.chat-msg-bubble').innerText,
      top: element.getBoundingClientRect().top,
    })))
    assert.deepEqual(actual.map(message => message.role), expected.map(([role]) => role))
    expected.forEach(([, text], index) => {
      assert.ok(actual[index].text.includes(text), actual[index].text.slice(0, 100))
      if (index) assert.ok(actual[index].top > actual[index - 1].top, 'bubbles follow the same vertical order on screen')
    })
  }
  await page.getByRole('heading', { name: '和另一个自己，聊聊。' }).waitFor()
  assert.equal(resolveCount, 0)
  assert.equal(await bubbles.count(), 0)
  await page.screenshot({ path: out + '/01-empty.png' })
  await composer.fill('第一条测试消息')
  await composer.press('Enter')
  const reply = page.locator('.chat-msg-ai').last()
  await reply.getByText('这段长回复', { exact: false }).waitFor()
  await assertMessages([['user', '第一条测试消息'], ['assistant', '这段长回复']])
  assert.equal(resolveCount, 1)
  await composer.fill('下一条未发送的草稿')
  const retry = reply.getByRole('button', { name: '重试本轮' })
  await retry.waitFor()
  assert.equal(await composer.inputValue(), '下一条未发送的草稿')
  await retry.click()
  await reply.locator('button.cite-chip').waitFor()
  await retry.waitFor({ state: 'hidden' })
  await page.locator('.chat-send:not([disabled])').waitFor()
  assert.equal(await reply.locator('code').textContent(), '[1]')
  assert.equal(await reply.getByRole('button', { name: /展开完整回复/ }).count(), 0)
  assert.equal(await composer.inputValue(), '下一条未发送的草稿')
  const posts = await page.evaluate(() => window.chatPosts)
  assert.equal(posts.length, 2)
  assert.deepEqual(posts[0], posts[1])

  const turns = [
    ['user', '第一条测试消息'], ['assistant', '这段长回复'],
    ['user', '第二条测试消息'], ['assistant', '第二轮回复。'],
  ]
  await composer.fill('第二条测试消息')
  await composer.press('Enter')
  await page.getByText('第二轮回复。', { exact: true }).waitFor()
  await page.locator('.mobile-chat-toolbar button[aria-label="返回今日对话"]:enabled').waitFor()
  await assertMessages(turns)
  assert.equal(resolveCount, 1)
  await page.screenshot({ path: out + '/02-streamed.png' })

  const sameTime = '2026-11-20T12:00:00+08:00'
  const persisted = turns.map(([role, content], index) => ({ id: index + 4, role, content, createdAt: sameTime }))
  savedMessages = [persisted[0], persisted[2], persisted[1], persisted[3]]
  await page.reload()
  await page.getByText('第二轮回复。', { exact: true }).waitFor()
  await assertMessages(turns)
  await page.screenshot({ path: out + '/03-reloaded.png' })

  const openHistory = page.getByRole('button', { name: '历史会话', exact: true })
  const history = page.getByRole('dialog', { name: '历史会话' })
  await openHistory.click()
  const openEarlier = history.getByRole('button', { name: /^之前的会话/ })
  await openEarlier.focus()
  await page.keyboard.press('Enter')
  await page.getByText('历史内容', { exact: true }).waitFor()
  await assertMessages([['assistant', '历史内容'], ['user', '历史提问'], ['assistant', '历史回复']])

  await openHistory.click()
  const removeEarlier = history.getByRole('button', { name: /^删除会话.*之前的会话/ })
  page.once('dialog', dialog => dialog.dismiss())
  await removeEarlier.click()
  assert.equal(deleteCount, 0)
  page.once('dialog', dialog => dialog.accept())
  await removeEarlier.click()
  await removeEarlier.waitFor({ state: 'hidden' })
  assert.equal(deleteCount, 1)
  assert.deepEqual(errors, [])
  console.log('PASS chat stream: empty day, two ordered turns, CRLF/split UTF-8, same-request retry, draft, citations, out-of-order history reload, legacy history and confirmed deletion')
} finally {
  await browser.close()
}
