
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'

const container = process.env.MIRROR_DIARY_DRAFT_TEST_CONTAINER
assert.ok(container && /^(mirror-diary-manual-db-|mirror-record-selective-index-test-)/.test(container),
  'Point this test at an explicitly named isolated Mirror database')
assert.equal(execFileSync('docker', ['inspect', '--format', '{{.Name}} {{.State.Running}}', container], { encoding: 'utf8' }).trim(),
  '/' + container + ' true')
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = 'http://127.0.0.1:5173'

async function api(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(base + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const result = await response.json()
  assert.equal(result.code, 200, path + ' ' + result.message)
  return result.data
}

async function testAccount() {
  const credentials = { username: 'draft_' + randomUUID().slice(0, 10), password: randomUUID().slice(0, 16) }
  await api('/auth/register', { method: 'POST', body: credentials })
  return api('/auth/login', { method: 'POST', body: credentials })
}

const main = await testAccount()
const other = await testAccount()
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1340, height: 920 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(22000)
  const trace = []
  const text = '这只是一条合成草稿。\n回家没买相机，先把今天记下来。'
  const textbox = page.getByRole('textbox', { name: '日记内容' })
  const overlayFix = () => page.addStyleTag({ content: '.batch-overlay{display:none!important}' })
  async function switchTo(account) {
    await page.goto(base + '/auth/login')
    await page.evaluate(session => {
      localStorage.setItem('mirror_token', session.token)
      localStorage.setItem('mirror_user', JSON.stringify(session.user))
      localStorage.removeItem('mirror_token_expires')
    }, account)
    await page.goto(base + '/records')
    await overlayFix()
  }
  async function openWriter() {
    await page.locator('button.record-capture').click()
    await textbox.waitFor()
  }

  await switchTo(main)
  await openWriter()
  await textbox.fill(text)
  await page.getByText('草稿已保留在此设备', { exact: true }).waitFor()
  await page.getByRole('button', { name: '关闭写日记' }).click()
  await openWriter()
  assert.equal(await textbox.inputValue(), text)

  await page.reload()
  await overlayFix()
  await openWriter()
  assert.equal(await textbox.inputValue(), text)

  await switchTo(other)
  await openWriter()
  assert.equal(await textbox.inputValue(), '')
  await textbox.fill('另一个账号的本机草稿')
  await switchTo(main)
  await openWriter()
  assert.equal(await textbox.inputValue(), text)
  trace.push('close, reload and account isolation passed')

  await page.getByText('AI 帮我整理', { exact: true }).click()
  await page.getByRole('button', { name: /交给 AI，返回列表/ }).click()
  await page.getByRole('button', { name: '去配置模型', exact: true }).waitFor()
  assert.equal(await textbox.inputValue(), text)
  await page.getByRole('button', { name: '去配置模型', exact: true }).click()
  await page.getByRole('button', { name: /返回日记草稿/ }).click()
  await textbox.waitFor()
  assert.equal(await textbox.inputValue(), text)
  await page.getByRole('button', { name: /交给 AI，返回列表/ }).click()
  await page.getByRole('button', { name: '改为仅保存' }).click()
  trace.push('model configuration failure and return preserved the original text')

  let first
  await page.route('**/assistant/actions/prepare', async route => {
    const reply = await route.fetch()
    assert.equal((await reply.json()).code, 200)
    first = { id: (await reply.json()).data.id, key: route.request().postDataJSON().prepareKey }
    await route.abort('connectionreset')
  }, { times: 1 })
  await page.locator('.write-submit').click()
  await page.locator('.toast-message').filter({ hasText: '暂时无法提交' }).first().waitFor()
  assert.equal(await textbox.inputValue(), text)
  assert.ok(first?.id)
  await page.reload()
  await overlayFix()
  await openWriter()
  assert.equal(await textbox.inputValue(), text)
  const repeat = page.waitForResponse(r => r.url().endsWith('/assistant/actions/prepare') && r.request().method() === 'POST')
  await page.locator('.write-submit').click()
  const reply = await repeat
  assert.equal(reply.request().postDataJSON().prepareKey, first.key)
  assert.equal((await reply.json()).data.id, first.id)
  await page.locator('.toast-message').filter({ hasText: '已保存为仅记录' }).first().waitFor()
  const card = await api('/assistant/actions/' + first.id, { token: main.token })
  assert.equal(card.state, 'SUCCEEDED')
  const record = await api('/records/' + card.result.recordId, { token: main.token })
  assert.equal(record.content, text)
  assert.equal(record.status, 'record_only')
  trace.push('retry with the same key after reload, saved once as record_only')

  await openWriter()
  assert.equal(await textbox.inputValue(), '')
  await textbox.fill('准备显式放弃的草稿')
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: '放弃草稿', exact: true }).click()
  await openWriter()
  assert.equal(await textbox.inputValue(), '')
  trace.push('successful submit and explicit discard cleared the local draft')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await overlayFix()
  async function openMobileWriter() {
    await page.getByRole('navigation', { name: '主导航', exact: true })
      .getByRole('button', { name: '新建记录或账目', exact: true }).click()
    await page.getByRole('dialog', { name: '写下此刻', exact: true })
      .getByRole('button', { name: '写日记', exact: true }).click()
    await textbox.waitFor()
  }
  await openMobileWriter()
  await textbox.fill('手机端未提交的草稿')
  await page.reload()
  await overlayFix()
  await openMobileWriter()
  assert.equal(await textbox.inputValue(), '手机端未提交的草稿')
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: '放弃草稿', exact: true }).click()
  trace.push('390px mobile capture restored the local draft after reload')
  for (const item of trace) console.log(item)
} finally {
  await browser.close()
}
