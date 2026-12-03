// Run against a loopback Vite server in preview mode with the synthetic data.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = new URL(process.env.MIRROR_DENSITY_PREVIEW_URL || 'http://127.0.0.1:5190').origin
assert.equal(new URL(origin).hostname, '127.0.0.1', 'Use an isolated loopback preview')
const output = process.env.MIRROR_DENSITY_SCREENSHOTS || '.verify/mobile-density'
await mkdir(output, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []
async function device(width, height, forcedMode) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(8000)
  page.on('pageerror', error => errors.push(error.message))
  if (forcedMode) await page.addInitScript(mode => localStorage.setItem('mirror.presentation-mode', mode), forcedMode)
  return page
}

async function open(page, path, mode) {
  await page.goto(origin + path)
  await page.getByRole('note').filter({ hasText: 'PUBLIC PREVIEW' }).waitFor()
  await page.locator(`.app.presentation-mode-${mode}[data-entry-ready="true"]`).waitFor()
}

async function inFirstScreen(locator) {
  await locator.waitFor()
  return locator.evaluate(element => {
    const box = element.getBoundingClientRect()
    const nav = document.querySelector('.bottom-nav').getBoundingClientRect()
    return box.top >= 0 && box.bottom <= nav.top + 1
  })
}

async function screenshot(page, name) {
  await page.screenshot({ path: join(output, name + '.png'), animations: 'disabled' })
}

try {
  const phone = await device(390, 844)
  await open(phone, '/records', 'mobile')
  const records = phone.locator('.records-page')
  assert.ok(await inFirstScreen(records.getByRole('button', { name: '写日记', exact: true })))
  assert.ok(await inFirstScreen(records.getByRole('button', { name: '对话', exact: true })))
  const rows = records.locator('.records-main [data-list-key]')
  assert.ok(await inFirstScreen(rows.nth(2)), 'Three complete entries fit in the records first screen')
  await screenshot(phone, 'records-mobile')
  await records.getByRole('button', { name: '对话', exact: true }).click()
  await phone.getByRole('button', { name: '返回记录', exact: true }).click()
  await phone.waitForURL(origin + '/records')

  await open(phone, '/calendar', 'mobile')
  const month = phone.locator('.calendar-widget-compact')
  const dateCells = month.locator('.calendar-day')
  await dateCells.first().waitFor()
  assert.equal(await dateCells.count(), 42, 'Month height is stable across six complete weeks')
  const cell = await dateCells.first().boundingBox()
  assert.ok(cell.width >= 44 && cell.height >= 44, 'Phone date targets are at least 44 by 44')
  assert.equal(await month.getByRole('button', { name: /^\d+年/ }).count(), await month.locator('.calendar-day:not(.other-month)').count())
  const selectedDate = phone.locator('.calendar-selected-day time[datetime]')
  assert.ok(await inFirstScreen(selectedDate))
  const agenda = phone.getByRole('group', { name: '所选日期内容' })
  assert.ok(await inFirstScreen(agenda))
  const selected = await selectedDate.getAttribute('datetime')
  const otherDay = month.locator('.calendar-day:not(.today):not(.other-month)').last()
  await otherDay.click()
  assert.notEqual(await selectedDate.getAttribute('datetime'), selected)
  await month.locator('.calendar-day.today').click()
  const diaries = phone.locator('.calendar-diary-row')
  assert.ok(await inFirstScreen(diaries.first()))
  await screenshot(phone, 'calendar-mobile')
  await agenda.getByRole('button', { name: /^账目/ }).click()
  await phone.locator('.calendar-ledger-row').first().waitFor()
  await screenshot(phone, 'calendar-mobile-ledger')

  await open(phone, '/mirror', 'mobile')
  const mirror = phone.locator('.mirror-page--mobile')
  assert.ok(await inFirstScreen(mirror.locator('.surface-copy--mobile')))
  assert.ok(await inFirstScreen(mirror.locator('.mobile-recent-status')))
  assert.ok(await inFirstScreen(mirror.locator('.growth-star-trigger')))
  assert.ok(await inFirstScreen(mirror.locator('.mobile-history-row').first()))
  await screenshot(phone, 'mirror-mobile')
  await mirror.locator('.surface-read').click()
  const profile = phone.locator('#mirror-mobile-profile .snapshot-reader-scroll')
  await profile.waitFor()
  await phone.keyboard.press('Escape')
  await profile.waitFor({ state: 'hidden' })
  assert.ok(await mirror.locator('.surface-read').evaluate(button => document.activeElement === button))
  await mirror.locator('.mobile-history-row').first().click()
  await profile.waitFor()
  await mirror.getByRole('button', { name: '回到最新', exact: true }).click()
  await mirror.getByRole('button', { name: /^收起画像/ }).click()
  const growth = mirror.locator('#mirror-growth-dock')
  await mirror.locator('.growth-star-trigger').click()
  await growth.waitFor()
  await growth.getByRole('button', { name: /^收起五维/ }).click()
  await growth.waitFor({ state: 'hidden' })
  await mirror.locator('.mobile-compare-toggle').click()
  await mirror.locator('#mirror-compare').waitFor()
  await mirror.locator('.mobile-compare-toggle').click()
  await mirror.locator('#mirror-compare').waitFor({ state: 'hidden' })
  await mirror.locator('.mobile-ledger-toggle').click()
  await mirror.getByRole('link', { name: '打开账本', exact: true }).waitFor()

  const narrow = await device(320, 600)
  await open(narrow, '/calendar', 'mobile')
  const narrowDates = narrow.locator('.calendar-widget-compact .calendar-day')
  await narrowDates.last().waitFor()
  assert.ok(await narrowDates.evaluateAll(cells => cells.every(cell => {
    const { left, right, width, height } = cell.getBoundingClientRect()
    return left >= 0 && right <= innerWidth && width >= 44 && height >= 44
  })), 'Every date fits on a 320px screen at a usable target size')

  const desktop = await device(1440, 900)
  for (const [path, desktopSelector, mobileSelector] of [
    ['/records', '.records-page .record-intro', '.mobile-record-write'],
    ['/calendar', '.calendar-page .agenda-heading', '.calendar-widget-compact'],
    ['/mirror', '.mirror-page .reflection-status', '.mobile-recent-status'],
  ]) {
    await open(desktop, path, 'desktop')
    await desktop.locator(desktopSelector).waitFor()
    assert.equal(await desktop.locator(mobileSelector + ':visible').count(), 0)
    assert.equal(await desktop.locator('.bottom-nav:visible').count(), 0)
    await screenshot(desktop, path.slice(1) + '-desktop')
  }

  const forcedMobile = await device(1440, 900, 'mobile')
  await open(forcedMobile, '/calendar', 'mobile')
  assert.ok(await inFirstScreen(forcedMobile.locator('.calendar-widget-compact')))
  const forcedDesktop = await device(390, 844, 'desktop')
  await open(forcedDesktop, '/calendar', 'desktop')
  await forcedDesktop.locator('.calendar-page .agenda-heading').waitFor()
  assert.equal(await forcedDesktop.locator('.calendar-widget-compact:visible').count(), 0)

  assert.deepEqual(errors, [])
  console.log('PASS Mobile records, calendar day tabs and mirror first-screen content; desktop and forced layouts preserved.')
} finally {
  await browser.close()
}
