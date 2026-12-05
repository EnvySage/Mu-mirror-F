import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = new URL(process.env.CALENDAR_UI_URL || 'http://127.0.0.1:4198').origin
const out = process.env.CALENDAR_SCREENSHOTS || '.verify/sidebar-calendar'
await mkdir(out, { recursive: true })

const today = '2026-12-05'
const ym = '2026-12'

let todayTasks = [
  { id: '11111111-1111-1111-1111-111111111111', title: '运动一小时', repeat: 'DAILY', completed: true, completedAt: '2026-12-05T08:00:00+08:00', skipped: false, version: 2 },
  { id: '22222222-2222-2222-2222-222222222222', title: '阅读三十页', repeat: 'DAILY', completed: false, completedAt: null, skipped: false, version: 1 },
]

function buildDisciplineBrief() {
  const todayCompleted = todayTasks.filter(item => item.completed).length
  return {
    start: '2026-12-01',
    end: '2026-12-31',
    today,
    days: [
      { date: '2026-12-01', completed: 0, total: 2 },
      { date: '2026-12-02', completed: 2, total: 2 },
      { date: '2026-12-03', completed: 1, total: 2 },
      { date: '2026-12-04', completed: 2, total: 2 },
      { date: '2026-12-05', completed: todayCompleted, total: todayTasks.length },
    ],
  }
}

const ledgerDays = [
  { date: '2026-12-02', expense: 68, income: 0, recovery: 0, netExpense: 68, flowCount: 1 },
  { date: '2026-12-03', expense: 25.5, income: 0, recovery: 0, netExpense: 25.5, flowCount: 1 },
  { date: '2026-12-04', expense: 0, income: 420, recovery: 0, netExpense: 0, flowCount: 1 },
  { date: '2026-12-05', expense: 233, income: 420, recovery: 114, netExpense: 119, flowCount: 4 },
]

const calendarMarks = {
  '2026-12-02': 1,
  '2026-12-03': 2,
  '2026-12-04': 1,
  '2026-12-05': 1,
}

const dayRecords = {
  '2026-12-05': [{ id: 501, content: '完成了今天的主要设计稿并记了一笔账。', status: 'done', createdAt: '2026-12-05T10:15:00+08:00', chunks: [{ id: 1501, recordId: 501, segment: '完成了今天的主要设计稿。', metadata: { title: '推进主设计稿', summary: '推进主设计稿', contentType: 'work', mood: ['focused'], keywords: ['设计'] }, hasEmbedding: true }] }],
}

async function installRoutes(page) {
  await page.addInitScript(() => {
    localStorage.setItem('mirror_token', 'calendar-ui-fixture')
    localStorage.setItem('mirror_user', JSON.stringify({ id: 'calendar-fixture', username: 'EnvySage' }))
  })
  await page.route('**/api/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    let data = {}
    if (path === '/api/auth/me' || path === '/api/auth/status') {
      data = { id: 'calendar-fixture', username: 'EnvySage' }
    } else if (path === '/api/records/calendar') {
      data = url.searchParams.get('month') === ym ? calendarMarks : {}
    } else if (path === '/api/records') {
      const start = url.searchParams.get('startDate')
      data = start ? (dayRecords[start] || []) : dayRecords['2026-12-05']
    } else if (path === '/api/ledger/brief') {
      data = { start: '2026-12-01', end: '2026-12-31', expense: 326.5, income: 840, recovery: 114, netExpense: 212.5, flowCount: 7, categories: [], days: ledgerDays }
    } else if (path === '/api/ledger/wish-events') {
      data = []
    } else if (path === '/api/ledger/records') {
      data = []
    } else if (path === '/api/discipline/brief') {
      data = buildDisciplineBrief()
    } else if (path === `/api/discipline/days/${today}`) {
      data = { date: today, today, editable: true, completed: todayTasks.filter(item => item.completed).length, total: todayTasks.length, items: todayTasks }
    } else if (path.startsWith(`/api/discipline/days/${today}/items/`) && path.endsWith('/completion') && request.method() === 'PUT') {
      const id = path.split('/')[6]
      const body = request.postDataJSON()
      todayTasks = todayTasks.map(item => item.id === id ? { ...item, completed: Boolean(body.completed), version: item.version + 1 } : item)
      data = todayTasks.find(item => item.id === id)
    } else if (path.startsWith('/api/discipline/days/')) {
      const date = path.split('/').at(-1)
      data = { date, today, editable: false, completed: 1, total: 2, items: [] }
    } else if (path === '/api/achievements/pending' || path === '/api/vault' || path === '/api/todos' || path === '/api/todos/open-chain' || path === '/api/mirror/sessions' || path === '/api/summaries' || path === '/api/summaries/missing') {
      data = path === '/api/todos' ? { todos: [] } : path === '/api/todos/open-chain' ? { chains: [] } : []
    } else if (path === '/api/glossary') {
      data = { pending: [], confirmed: [], dismissed: [] }
    } else if (path === '/api/mirror/stats') {
      data = { days: 30, recordDaily: [], moodDaily: [], hourDist: [], weekdayDist: [], keywordTop: [], todo: { total: 0, completed: 0, openItems: [] } }
    }
    await route.fulfill({ json: { code: 200, message: 'OK', data } })
  })
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []

try {
  // 1. Desktop 1440x900
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  desktop.on('pageerror', err => errors.push(err.message))
  await installRoutes(desktop)
  await desktop.goto(`${base}/calendar`, { waitUntil: 'networkidle' })
  await desktop.locator('.calendar-day .calendar-discipline-mark').first().waitFor()

  const navLabels = await desktop.locator('.sidebar-nav .nav-row b').allTextContents()
  assert.deepEqual(navLabels, ['RECORDS', 'CALENDAR', 'LEDGER', 'MIRROR', 'DIALOGUE', 'ARCHIVE', 'GALLERY', 'TAROT'])

  const recordsNav = desktop.locator('.sidebar-nav .nav-row').first()
  assert.ok(await recordsNav.evaluate(el => el.classList.contains('is-featured') && !el.classList.contains('active')))
  assert.equal(await recordsNav.locator('.nav-featured-badge').count(), 0)

  const day1 = desktop.getByRole('button', { name: /^2026年12月1日/ })
  const day2 = desktop.getByRole('button', { name: /^2026年12月2日/ })
  const day3 = desktop.getByRole('button', { name: /^2026年12月3日/ })
  const day4 = desktop.getByRole('button', { name: /^2026年12月4日/ })
  const day5 = desktop.getByRole('button', { name: /^2026年12月5日/ })
  const day10 = desktop.getByRole('button', { name: /^2026年12月10日/ })

  assert.equal(await day1.locator('.calendar-discipline-mark').count(), 0, '0/2 completed shows no discipline dot')
  assert.equal(await day1.locator('.calendar-day-bill').count(), 0, 'no bill on day 1 shows nothing')
  assert.equal(await day10.locator('.calendar-discipline-mark, .calendar-day-bill').count(), 0, 'empty future day shows nothing')

  assert.equal(await day2.locator('.calendar-discipline-mark.is-complete').count(), 1)
  assert.deepEqual(await day2.locator('.calendar-bill-line').allTextContents(), ['-¥68'])

  assert.equal(await day3.locator('.calendar-discipline-mark.is-partial').count(), 1)
  assert.deepEqual(await day3.locator('.calendar-bill-line').allTextContents(), ['-¥25.5'])

  assert.equal(await day4.locator('.calendar-discipline-mark.is-complete').count(), 1)
  assert.deepEqual(await day4.locator('.calendar-bill-line').allTextContents(), ['+¥420'])

  assert.equal(await day5.locator('.calendar-discipline-mark.is-partial').count(), 1)
  assert.deepEqual(await day5.locator('.calendar-bill-line').allTextContents(), ['-¥119', '+¥420'])

  const overflowDesktop = await desktop.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  assert.equal(overflowDesktop, false)
  await desktop.screenshot({ path: join(out, 'desktop-calendar-1440.png'), animations: 'disabled' })

  // Toggle remaining task on today and verify calendar updates live to complete
  await desktop.getByRole('button', { name: /^今日自律/ }).click()
  const sheet = desktop.getByRole('dialog', { name: '今日自律' })
  await sheet.waitFor()
  await sheet.getByRole('checkbox', { name: /阅读三十页/ }).click()
  await sheet.getByText(/2 \/ 2 已完成/).waitFor()
  await desktop.getByRole('button', { name: '关闭详情' }).click()
  await day5.locator('.calendar-discipline-mark.is-complete').waitFor()
  await desktop.screenshot({ path: join(out, 'desktop-calendar-updated-1440.png'), animations: 'disabled' })

  // Navigate to records so we inspect active state too
  await recordsNav.click()
  await desktop.waitForURL(`${base}/records`)
  assert.ok(await recordsNav.evaluate(el => el.classList.contains('active')))
  await desktop.screenshot({ path: join(out, 'desktop-records-1440.png'), animations: 'disabled' })
  await desktop.close()

  // 2. Mobile 390x844 and 320x600
  for (const [width, height] of [[390, 844], [320, 600]]) {
    const mobile = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
    mobile.on('pageerror', err => errors.push(err.message))
    await installRoutes(mobile)
    await mobile.goto(`${base}/calendar`, { waitUntil: 'networkidle' })
    await mobile.locator('.calendar-widget-compact .calendar-discipline-mark').first().waitFor()
    const mDay3 = mobile.getByRole('button', { name: /^2026年12月3日/ })
    const mDay5 = mobile.getByRole('button', { name: /^2026年12月5日/ })
    assert.deepEqual(await mDay3.locator('.calendar-bill-line').allTextContents(), ['-25.5'])
    assert.deepEqual(await mDay5.locator('.calendar-bill-line').allTextContents(), ['+301'])
    assert.ok(await mobile.locator('.calendar-widget-compact .calendar-day').evaluateAll(cells => cells.every(cell => {
      const r = cell.getBoundingClientRect()
      return r.left >= 0 && r.right <= innerWidth + 0.5 && r.width >= 44 && r.height >= 44
    })), `Cells fit ${width}px without overflow`)
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false)
    await mobile.screenshot({ path: join(out, `mobile-calendar-${width}.png`), animations: 'disabled' })
    await mobile.close()
  }

  assert.deepEqual(errors, [])
  console.log('PASS sidebar order/highlight and calendar discipline marks + bills across desktop and mobile')
} finally {
  await browser.close()
}
