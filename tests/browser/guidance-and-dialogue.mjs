import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = new URL(process.env.GUIDANCE_UI_URL || 'http://127.0.0.1:4198').origin
const out = process.env.GUIDANCE_SCREENSHOTS || '.verify/guidance-dialogue'
await mkdir(out, { recursive: true })

const today = '2026-12-05'

const pendingGlossary = [
  { id: 901, term: '蓝时', aliases: ['Blue hour'], description: '每天傍晚独自整理思绪的半小时', status: 'pending' },
  { id: 902, term: '手冲角', aliases: [], description: '书桌左边放滤杯和豆子的角落', status: 'pending' },
]

const mirrorLatest = {
  id: 301,
  snapshot_type: 'manual',
  period_start: '2026-12-01',
  period_end: '2026-12-05',
  created_at: '2026-12-05T09:20:00+08:00',
  overall_summary: '这几天节奏稳了下来，白天推进主线，晚上会留一段安静时间给自己复盘。',
  mood_analysis: '总体平稳，有轻度专注与放松交替。',
  learning_analysis: '持续阅读并整理了个人词典草稿。',
  todo_analysis: '今日两项日常任务均在推进中。',
  rhythm_analysis: '早晚节奏较固定。',
  user_tags: ['清晨梳理', '蓝时'],
  drift_distance: 0.142,
}

async function installRoutes(page) {
  await page.addInitScript(() => {
    localStorage.setItem('mirror_token', 'guidance-ui-fixture')
    localStorage.setItem('mirror_user', JSON.stringify({ id: 'guidance-fixture', username: 'EnvySage' }))
  })
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    const path = url.pathname
    let data = {}
    if (path === '/api/auth/me' || path === '/api/auth/status') {
      data = { id: 'guidance-fixture', username: 'EnvySage' }
    } else if (path === '/api/glossary') {
      data = { pending: pendingGlossary, confirmed: [], dismissed: [] }
    } else if (path === '/api/glossary/revisions') {
      data = []
    } else if (path === '/api/mirror/latest') {
      data = mirrorLatest
    } else if (path === '/api/mirror/history' || path === '/api/mirror/timeline') {
      data = [mirrorLatest]
    } else if (path === '/api/mirror/stats') {
      data = {
        days: 30,
        record_count: 14,
        active_days: 9,
        mood_dist: [{ mood: 'focused', label: '专注', count: 6, color: '#50edfa' }],
        keyword_top: [{ keyword: '设计', count: 5 }],
        recordDaily: [],
        moodDaily: [],
        hourDist: [],
        weekdayDist: [],
        todo: { total: 4, completed: 3, open_items: [{ id: 1, title: '整理周五复盘', created_at: '2026-12-04T20:00:00+08:00' }] },
      }
    } else if (path === '/api/mirror/growth') {
      data = {
        configured: true,
        axes: [
          { key: 'knowledge', name: '学识', total_points: 18 },
          { key: 'courage', name: '勇气', total_points: 14 },
          { key: 'action', name: '行动', total_points: 20 },
          { key: 'empathy', name: '体贴', total_points: 16 },
          { key: 'expression', name: '表达', total_points: 15 },
        ],
      }
    } else if (path === '/api/discipline/brief') {
      data = { start: '2026-12-01', end: '2026-12-31', today, days: [{ date: today, completed: 1, total: 2 }] }
    } else if (path === `/api/discipline/days/${today}`) {
      data = { date: today, today, editable: true, completed: 1, total: 2, items: [] }
    } else if (path === '/api/ledger/brief') {
      data = { start: '2026-12-01', end: '2026-12-31', expense: 0, income: 0, recovery: 0, netExpense: 0, flowCount: 0, categories: [], days: [] }
    } else if (path === '/api/settings') {
      data = { defaultRecordMode: 'quick', halfLifeDays: 14, chatLookbackDays: 30 }
    } else if (path === '/api/records') {
      data = [
        { id: 601, content: '测试', status: 'record_only', createdAt: '2026-12-05T10:00:00+08:00', chunks: [] },
      ]
    } else if (path === '/api/records/calendar') {
      data = {}
    } else if (path === '/api/todos') {
      data = { todos: [] }
    } else if (path === '/api/todos/open-chain') {
      data = { chains: [] }
    } else if (
      path === '/api/achievements/pending' ||
      path === '/api/vault' ||
      path === '/api/mirror/sessions' ||
      path === '/api/summaries' ||
      path === '/api/summaries/missing' ||
      path === '/api/ledger/wish-events' ||
      path === '/api/ledger/records'
    ) {
      data = []
    }
    await route.fulfill({ json: { code: 200, message: 'OK', data } })
  })
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []

try {
  // 1. Desktop 1440x900: sidebar without '常用', mirror -> chat, settings red-dot nav & section
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  desktop.on('pageerror', err => errors.push(err.message))
  await installRoutes(desktop)

  await desktop.goto(`${base}/mirror`, { waitUntil: 'networkidle' })
  await desktop.locator('.sidebar-nav .nav-row').first().waitFor()
  const recordsNav = desktop.locator('.sidebar-nav .nav-row').first()
  assert.ok(await recordsNav.evaluate(el => el.classList.contains('is-featured')))
  assert.equal(await desktop.locator('.nav-featured-badge').count(), 0, '常用 pill removed from sidebar')
  assert.equal(await desktop.locator('.settings-row .pending').innerText(), '2')

  const mirrorSurface = desktop.locator('.mirror-surface.is-chat-clickable')
  await mirrorSurface.waitFor()
  await desktop.locator('.surface-chat--desktop').waitFor()
  await desktop.screenshot({ path: join(out, 'desktop-mirror-1440.png'), animations: 'disabled' })

  await desktop.locator('.surface-chat--desktop').click()
  await desktop.waitForURL(`${base}/chat`)

  await desktop.goto(`${base}/mirror`, { waitUntil: 'networkidle' })
  await desktop.locator('.mirror-surface .surface-summary').click()
  await desktop.waitForURL(`${base}/chat`)

  await desktop.goto(`${base}/settings`, { waitUntil: 'networkidle' })
  const glossaryNavDotDesktop = desktop.locator('.settings-index a[href="#settings-glossary"] .settings-index-dot')
  await glossaryNavDotDesktop.waitFor()
  assert.ok(await glossaryNavDotDesktop.isVisible())
  assert.match(await desktop.locator('#settings-glossary .settings-title-pending').innerText(), /2\s*条待确认/)
  assert.ok(await desktop.locator('.glossary-filter-dot').isVisible())
  assert.equal(await desktop.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false)
  await desktop.screenshot({ path: join(out, 'desktop-settings-dot-1440.png'), animations: 'disabled' })

  // Switching to mobile layout on desktop, then back via exposed rescue tab restores auto mode so viewport resize switches live
  await desktop.getByRole('button', { name: '切换到手机布局' }).click()
  await desktop.locator('.app.presentation-mode-mobile').waitFor()
  await desktop.getByRole('button', { name: '切换到桌面布局' }).click()
  await desktop.locator('.app.presentation-mode-desktop').waitFor()
  assert.equal(await desktop.evaluate(() => localStorage.getItem('mirror.presentation-mode')), 'auto')
  await desktop.setViewportSize({ width: 390, height: 844 })
  await desktop.locator('.app.presentation-mode-mobile').waitFor()
  await desktop.setViewportSize({ width: 1440, height: 900 })
  await desktop.locator('.app.presentation-mode-desktop').waitFor()
  await desktop.close()

  // 1b. Desktop hover motion check with animations enabled: record-paper-label stays cleanly above hovered record-card
  const motionDesktop = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' })
  motionDesktop.on('pageerror', err => errors.push(err.message))
  await installRoutes(motionDesktop)
  await motionDesktop.goto(`${base}/records`, { waitUntil: 'networkidle' })
  const recordLayout = motionDesktop.locator('.records-day-flow .record-layout').first()
  const paperLabel = recordLayout.locator('.record-paper-label')
  const recordCard = recordLayout.locator('.record-card')
  await paperLabel.waitFor()
  await recordCard.hover()
  await motionDesktop.waitForTimeout(360)
  const layerCheck = await recordLayout.evaluate(el => {
    const label = el.querySelector('.record-paper-label')
    const card = el.querySelector('.record-card')
    const lz = Number(getComputedStyle(label).zIndex) || 0
    const cz = Number(getComputedStyle(card).zIndex) || 0
    const lb = label.getBoundingClientRect()
    const cb = card.getBoundingClientRect()
    const hit = document.elementFromPoint(lb.left + lb.width / 2, lb.top + lb.height / 2)
    return { lz, cz, above: lb.top < cb.top, notSwallowed: lb.bottom > cb.top, hitTag: hit?.tagName }
  })
  assert.ok(layerCheck.lz > layerCheck.cz, `Label z-index (${layerCheck.lz}) must exceed hovered card z-index (${layerCheck.cz})`)
  assert.ok(layerCheck.above, 'JUST A MOMENT ribbon remains visually above hovered card edge')
  await motionDesktop.screenshot({ path: join(out, 'desktop-record-hover-1440.png') })
  await motionDesktop.close()

  // 2. Mobile 390x844: red-dot chain (Explore -> Settings -> 05 LEXICON), featured Dialogue bar, Mirror card -> Dialogue
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  mobile.on('pageerror', err => errors.push(err.message))
  await installRoutes(mobile)

  await mobile.goto(`${base}/records`, { waitUntil: 'networkidle' })
  const exploreBtn = mobile.getByRole('button', { name: '探索', exact: true })
  await exploreBtn.waitFor()
  await mobile.locator('.bottom-nav .explore-badge').waitFor()
  assert.ok(await mobile.locator('.bottom-nav .explore-badge').isVisible())

  await exploreBtn.click()
  const sheet = mobile.locator('#mobile-explore')
  await sheet.waitFor()
  const dialogueBtn = sheet.getByRole('button', { name: /^对话/ })
  await dialogueBtn.waitFor()
  assert.ok(await dialogueBtn.evaluate(el => el.classList.contains('explore-dialogue')))
  const settingsDotInExplore = sheet.locator('.explore-destination', { hasText: '设置' }).locator('.explore-pending-dot')
  await settingsDotInExplore.waitFor()
  assert.ok(await settingsDotInExplore.isVisible())
  const sheetHeight = await sheet.evaluate(el => el.getBoundingClientRect().height)
  assert.ok(sheetHeight <= 844 / 2 + 1, `Explore height ${sheetHeight} <= 423`)
  await mobile.screenshot({ path: join(out, 'mobile-explore-guidance-390.png'), animations: 'disabled' })

  await dialogueBtn.click()
  await mobile.waitForURL(`${base}/chat`)

  await mobile.goto(`${base}/records`, { waitUntil: 'networkidle' })
  await exploreBtn.click()
  await sheet.waitFor()
  await sheet.getByRole('button', { name: /^设置/ }).click()
  await mobile.waitForURL(`${base}/settings`)
  const glossaryNavDotMobile = mobile.locator('.settings-index a[href="#settings-glossary"] .settings-index-dot')
  await glossaryNavDotMobile.waitFor()
  assert.ok(await glossaryNavDotMobile.isVisible(), '05 LEXICON nav dot must be visible on mobile settings')
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false)
  await mobile.screenshot({ path: join(out, 'mobile-settings-dot-390.png'), animations: 'disabled' })

  await mobile.goto(`${base}/mirror`, { waitUntil: 'networkidle' })
  await mobile.locator('.mirror-composition--mobile .mirror-surface.is-chat-clickable').waitFor()
  const readBtn = mobile.locator('.surface-copy--mobile .surface-read')
  const chatBtnMobile = mobile.locator('.surface-copy--mobile .surface-chat')
  await readBtn.waitFor()
  await chatBtnMobile.waitFor()
  const fits = await mobile.evaluate(() => {
    const navTop = document.querySelector('.bottom-nav').getBoundingClientRect().top
    const card = document.querySelector('.surface-copy--mobile').getBoundingClientRect()
    const growth = document.querySelector('.growth-star-trigger').getBoundingClientRect()
    return card.top >= 0 && card.bottom <= navTop && growth.bottom <= navTop + 1
  })
  assert.ok(fits, 'Mirror card + growth remain in first mobile screen')
  await mobile.screenshot({ path: join(out, 'mobile-mirror-chat-390.png'), animations: 'disabled' })

  // Clicking 查看完整画像 still opens profile sheet rather than navigating to chat
  await readBtn.click()
  await mobile.locator('#mirror-mobile-profile .mirror-hero').waitFor()
  assert.equal(new URL(mobile.url()).pathname, '/mirror')
  await readBtn.click()
  await mobile.locator('#mirror-mobile-profile .mirror-hero').waitFor({ state: 'hidden' })

  // Clicking non-button area of the mirror hero card navigates to /chat
  await mobile.locator('.surface-copy--mobile .surface-summary').click()
  await mobile.waitForURL(`${base}/chat`)

  // Explicit mobile dialogue button navigates to /chat too
  await mobile.goto(`${base}/records`, { waitUntil: 'networkidle' })
  const topSwitchRecords = mobile.getByRole('button', { name: '切换到桌面布局' })
  await topSwitchRecords.waitFor()
  const recordsTopBox = await topSwitchRecords.boundingBox()
  assert.ok(recordsTopBox && recordsTopBox.y < 75, `Records top-right desktop button stays in masthead (y=${recordsTopBox?.y})`)
  await mobile.screenshot({ path: join(out, 'mobile-records-top-390.png'), animations: 'disabled' })

  await mobile.goto(`${base}/mirror`, { waitUntil: 'networkidle' })
  const topSwitchMirror = mobile.getByRole('button', { name: '切换到桌面布局' })
  await topSwitchMirror.waitFor()
  const mirrorTopBox = await topSwitchMirror.boundingBox()
  assert.ok(mirrorTopBox && mirrorTopBox.y < 75, `Mirror top-right desktop button stays in masthead (y=${mirrorTopBox?.y})`)
  await chatBtnMobile.waitFor()
  await chatBtnMobile.click()
  await mobile.waitForURL(`${base}/chat`)

  // External top toolbar layout switch button stays visible in Chat toolbar and cleanly handles forced narrow desktop rail
  const topSwitchChat = mobile.getByRole('button', { name: '切换到桌面布局' })
  await topSwitchChat.waitFor()
  const chatTopBox = await topSwitchChat.boundingBox()
  assert.ok(chatTopBox && chatTopBox.y < 75, `Chat top toolbar desktop button stays in header (y=${chatTopBox?.y})`)
  await mobile.screenshot({ path: join(out, 'mobile-chat-top-390.png'), animations: 'disabled' })
  await topSwitchChat.click()
  await mobile.locator('.app.presentation-mode-desktop').waitFor()
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false)
  await mobile.screenshot({ path: join(out, 'narrow-desktop-64px-390.png'), animations: 'disabled' })
  await mobile.getByRole('button', { name: '切换到手机布局' }).click()
  await mobile.locator('.app.presentation-mode-mobile').waitFor()
  assert.equal(await mobile.evaluate(() => localStorage.getItem('mirror.presentation-mode')), 'auto')

  // Verify narrow 320px top headers don't overflow horizontally
  await mobile.setViewportSize({ width: 320, height: 600 })
  for (const path of ['/records', '/calendar', '/mirror', '/chat']) {
    await mobile.goto(`${base}${path}`, { waitUntil: 'networkidle' })
    await mobile.getByRole('button', { name: '切换到桌面布局' }).waitFor()
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, `No 320px overflow on ${path}`)
  }

  assert.deepEqual(errors, [])
  console.log('PASS guidance-and-dialogue: desktop & mobile sidebar/glossary dots/explore dialogue/mirror->chat checks passed')
} finally {
  await browser.close()
}
