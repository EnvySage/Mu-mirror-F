import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.MIRROR_UI_URL || 'http://127.0.0.1:15289'
const out = process.env.MIRROR_DISCIPLINE_SCREENSHOTS || '.verify/daily-discipline'
const account = { username: process.env.MIRROR_DISCIPLINE_USER, password: process.env.MIRROR_DISCIPLINE_PASSWORD }
assert.ok(account.username && account.password, 'Provide the dedicated local test credentials in the environment')
await mkdir(out, { recursive: true })

async function api(path, method = 'GET', body, token) {
  const response = await fetch(base + '/api' + path, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  return { status: response.status, ...(await response.json()) }
}

const login = await api('/auth/login', 'POST', account)
assert.equal(login.code, 200, login.message)
const { token, user } = login.data
const fetchSnapshot = async () => {
  const reply = await api('/discipline/days/today', 'GET', null, token)
  assert.equal(reply.code, 200, reply.message)
  return reply.data
}
const today = (await fetchSnapshot()).date
const yesterday = new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10)
const pickedDay = key => {
  const [year, month, day] = key.split('-').map(Number)
  return new RegExp('^' + year + '年' + month + '月' + day + '日')
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []
async function openDevice(width, height) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' })
  await context.addInitScript(({ user, token }) => {
    localStorage.setItem('mirror_token', token)
    localStorage.setItem('mirror_user', JSON.stringify(user))
  }, { user, token })
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  page.on('pageerror', error => errors.push(error.message))
  return page
}

const close = page => page.getByRole('button', { name: '关闭详情' }).click()
const todayEntry = page => page.getByRole('button', { name: /^今日自律(?: \d+\/\d+)?$/ })
async function openToday(page) {
  const entry = todayEntry(page)
  await entry.waitFor()
  const box = await entry.boundingBox()
  assert.ok(box && box.y >= 0 && box.y + box.height <= page.viewportSize().height, '今日自律入口在首屏')
  await entry.click()
}
const dialog = page => page.getByRole('dialog', { name: '今日自律' })
const task = (page, text) => dialog(page).getByRole('checkbox', { name: new RegExp(text) })
const add = async (page, title, repeat = 'DAILY') => {
  await dialog(page).getByRole('textbox', { name: '任务标题' }).fill(title)
  await dialog(page).getByLabel('重复').selectOption(repeat)
  await dialog(page).getByRole('button', { name: '添加任务' }).click()
  await task(page, title).waitFor()
}

try {
  const desktop = await openDevice(1440, 900)
  await desktop.goto(base + '/calendar')
  await openToday(desktop)
  await dialog(desktop).getByText('今天还没有任务。').waitFor()
  const currentPane = await dialog(desktop).getByRole('region', { name: '当前任务' }).boundingBox()
  const editorPane = await dialog(desktop).getByRole('region', { name: '任务修改区' }).boundingBox()
  assert.ok(currentPane && editorPane && currentPane.x + currentPane.width <= editorPane.x, '桌面清单排列在修改区左侧')
  assert.equal(await dialog(desktop).getByLabel('重复').inputValue(), 'DAILY')
  await add(desktop, '运动一小时')
  await add(desktop, '整理桌面', 'ONCE')
  await task(desktop, '运动一小时').click()
  await dialog(desktop).getByText(/1 \/ 2 已完成/).waitFor()
  const progress = dialog(desktop).getByRole('progressbar', { name: '自律完成进度' })
  assert.equal(await progress.getAttribute('aria-valuenow'), '1')
  assert.equal(await progress.getAttribute('aria-valuemax'), '2')
  await desktop.screenshot({ path: out + '/calendar-desktop.png' })

  await desktop.reload()
  await openToday(desktop)
  await dialog(desktop).getByText(/1 \/ 2 已完成/).waitFor()
  assert.ok(await task(desktop, '运动一小时').isChecked())
  const mobile = await openDevice(390, 844)
  await mobile.goto(base + '/calendar')
  await openToday(mobile)
  await dialog(mobile).getByText(/1 \/ 2 已完成/).waitFor()
  await mobile.screenshot({ path: out + '/calendar-mobile.png' })
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await dialog(mobile).getByRole('button', { name: '编辑 运动一小时' }).click()
  const mobileOperation = dialog(mobile).getByLabel('操作')
  assert.ok(await mobileOperation.evaluate(element => document.activeElement === element))
  assert.equal(await dialog(mobile).getByLabel('生效范围').inputValue(), 'FUTURE')
  await dialog(mobile).getByText(/使用新标题，今天保留/).waitFor()
  await dialog(mobile).getByRole('textbox', { name: '新标题' }).fill('拉伸半小时')
  await dialog(mobile).getByRole('button', { name: '保存修改' }).click()
  await dialog(mobile).getByRole('button', { name: '添加任务' }).waitFor()
  assert.ok((await fetchSnapshot()).items.some(item => item.title === '运动一小时' && item.completed))

  await dialog(mobile).getByRole('button', { name: '编辑 运动一小时' }).click()
  await dialog(mobile).getByLabel('生效范围').selectOption('TODAY')
  await dialog(mobile).getByRole('textbox', { name: '新标题' }).fill('运动四十分钟')
  const save = dialog(mobile).getByRole('button', { name: '保存修改' })
  assert.ok(await save.isDisabled())
  await dialog(mobile).getByLabel('修改标题会清除本次勾选').check()
  await save.click()
  await task(mobile, '运动四十分钟').waitFor()
  assert.equal(await task(mobile, '运动四十分钟').isChecked(), false)

  // The desktop still has the previous version. This PATCH goes to the actual backend.
  await dialog(desktop).getByRole('button', { name: '编辑 运动一小时' }).click()
  await dialog(desktop).getByRole('textbox', { name: '新标题' }).fill('过期标签页')
  await dialog(desktop).getByRole('button', { name: '保存修改' }).click()
  await desktop.getByText('任务已更新，请刷新后再试').first().waitFor()
  await task(desktop, '运动四十分钟').waitFor()
  assert.equal(await dialog(desktop).getByRole('button', { name: '保存修改' }).count(), 0)

  await dialog(mobile).getByRole('button', { name: '编辑 整理桌面' }).click()
  await dialog(mobile).getByLabel('操作').selectOption('REMOVE')
  await dialog(mobile).getByRole('button', { name: '保存修改' }).click()
  await dialog(mobile).getByText(/0 \/ 1 已完成/).waitFor()

  // Only a GET is paused to force out-of-order results. Other requests use the real API.
  await close(desktop)
  let release
  const delay = new Promise(resolve => { release = resolve })
  let intercepted
  const paused = new Promise(resolve => { intercepted = resolve })
  await desktop.route('**/api/discipline/days/' + yesterday, async route => {
    intercepted()
    const upstream = await route.fetch()
    await delay
    await route.fulfill({ response: upstream }).catch(() => {})
  }, { times: 1 })
  if (today.slice(0, 7) === yesterday.slice(0, 7)) {
    await desktop.getByRole('button', { name: pickedDay(yesterday) }).click()
    await paused
    await desktop.getByRole('button', { name: pickedDay(today) }).click()
    await desktop.getByRole('button', { name: /^今日自律 0\/1$/ }).waitFor()
    release()
    await desktop.waitForTimeout(350)
    assert.equal(await desktop.getByRole('button', { name: /^今日自律 0\/1$/ }).count(), 1)
  } else {
    release()
  }
  await mobile.goto(base + '/calendar?discipline=' + yesterday)
  const historical = mobile.getByRole('dialog', { name: '自律清单' })
  await historical.getByText(/历史只读/).waitFor()
  assert.ok(await historical.getByRole('checkbox', { name: /历史运动/ }).isDisabled())
  assert.ok(await historical.getByRole('checkbox', { name: /历史运动/ }).isChecked())
  assert.equal(await historical.getByRole('button', { name: '添加任务' }).count(), 0)
  await mobile.screenshot({ path: out + '/calendar-history.png' })
  await close(mobile)
  await mobile.getByRole('button', { name: /^自律 \d+\/\d+$/ }).waitFor()
  await openToday(mobile)
  await dialog(mobile).getByRole('button', { name: '添加任务' }).waitFor()

  await desktop.goto(base + '/records/' + yesterday)
  const recordsHistory = desktop.getByRole('region', { name: '当天自律' })
  const pastTask = recordsHistory.getByRole('checkbox', { name: /历史运动/ })
  await pastTask.waitFor()
  assert.ok(await pastTask.isChecked())
  assert.ok(await pastTask.isDisabled())

  await mobile.goto(base + '/records')
  await mobile.getByRole('button', { name: '打开概览侧栏' }).click()
  const overview = mobile.getByRole('dialog', { name: '概览侧栏' })
  const recordsToday = overview.getByRole('region', { name: '今日自律' })
  const overviewTask = recordsToday.getByRole('checkbox', { name: /运动四十分钟/ })
  await overviewTask.click()
  await recordsToday.getByText('1/1', { exact: true }).waitFor()
  assert.equal((await fetchSnapshot()).completed, 1)
  await overviewTask.click()
  await recordsToday.getByText('0/1', { exact: true }).waitFor()
  await overview.getByRole('button', { name: '关闭' }).click()
  await mobile.getByRole('link', { name: /今日自律 0\/1/ }).click()
  await dialog(mobile).getByText(/0 \/ 1 已完成/).waitFor()
  await mobile.goto(base + '/mirror')
  await mobile.getByRole('link', { name: /今日自律 0\/1/ }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Calendar desktop/mobile, reload and cross-context visibility, titles/scopes, skip, real 409, history, date race, records and mirror summaries passed.')
} finally {
  await browser.close()
}
