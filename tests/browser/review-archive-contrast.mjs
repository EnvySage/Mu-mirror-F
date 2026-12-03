// Browser checks with a synthetic account and local HTTP fixtures.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const output = process.env.MIRROR_REVIEW_SCREENSHOTS || '.verify/review-archive'
await mkdir(output, { recursive: true })
process.env.VITE_DEMO_PREVIEW = 'false'
process.env.VITE_API_BASE_URL = '/api'
process.env.VITE_API_TARGET = 'http://127.0.0.1:9'
const cacheDir = await mkdtemp(join(tmpdir(), 'mirror-review-browser-'))
const server = await createServer({ mode: 'development', cacheDir, server: { host: '127.0.0.1', port: 0 } })

const original = '午休沿河走了十分钟。\n回来后把手头的任务写成了一张清单。'
const createdAt = new Date().toISOString()
const profile = { id: 801, createdAt, snapshotType: 'manual', overallSummary: '这段时间给自己留了一些安静的空档。', contextStatus: 'usable' }
const months = ['2026-11', '2026-10']
function candidate(id, preparationStatus, mode, state = 'PENDING') {
  return {
    id, state, preparationStatus: preparationStatus === 'SAVE_ONLY' ? 'READY' : preparationStatus,
    kind: 'record.create', version: 1, createdAt,
    payload: { rawContent: original, mode, recordDraft: {
      preparationStatus, mode, rawContent: original, finalContent: original, indexPolicyVersion: 1,
      segments: [{ draftId: id, text: original, contentType: 'record', memoryEnabled: false }],
    } },
  }
}

async function openCandidate(page, id) {
  await page.locator(`[data-workflow-id="${id}"]`).click()
  const review = page.locator('.review-workspace')
  await review.waitFor()
  return review
}

async function contrast(locator, surface) {
  return locator.evaluate((element, surface) => {
    const channels = value => value.match(/[\d.]+/g).map(Number)
    const luminance = values => values.slice(0, 3).map(channel => {
      const normal = channel / 255
      return normal <= .04045 ? normal / 12.92 : ((normal + .055) / 1.055) ** 2.4
    }).reduce((sum, channel, i) => sum + channel * [.2126, .7152, .0722][i], 0)
    const foreground = luminance(channels(getComputedStyle(element).color))
    let background = [6, 18, 63]
    const ancestors = []
    for (let current = element.closest(surface) || element; current; current = current.parentElement) ancestors.unshift(current)
    for (const layer of ancestors) {
      const color = channels(getComputedStyle(layer).backgroundColor)
      const alpha = color[3] ?? 1
      background = background.map((prior, i) => color[i] * alpha + prior * (1 - alpha))
    }
    const before = getComputedStyle(element, '::before')
    const fill = channels(before.backgroundColor)
    if (before.content !== 'none' && (fill[3] ?? 1) > .99) background = fill
    const back = luminance(background)
    return (Math.max(foreground, back) + .05) / (Math.min(foreground, back) + .05)
  }, surface)
}

let browser
try {
  await server.listen()
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  for (const [width, height] of [[1440, 900], [390, 844], [320, 568]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
    page.setDefaultTimeout(5000)
    const errors = []
    const saves = []
    const retries = []
    const calls = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(() => {
      localStorage.setItem('mirror_token', 'review-archive-browser-fixture')
      localStorage.setItem('mirror_user', JSON.stringify({ id: 'review-fixture', username: '界面验收' }))
    })
    const cards = new Map([
      candidate('fallback', 'SAVE_ONLY', 'ONLY_SAVE'),
      candidate('only', 'READY', 'ONLY_SAVE'),
      candidate('failed', 'FAILED', 'AI_ASSISTED', 'FAILED'),
      candidate('assisted', 'READY', 'AI_ASSISTED'),
    ].map(card => [card.id, card]))
    await page.route(url => url.origin === origin && url.pathname.startsWith('/api/'), async route => {
      const request = route.request()
      const url = new URL(request.url())
      const { pathname } = url
      let data = []
      const action = pathname.match(/^\/api\/assistant\/actions\/([^/]+)(?:\/(confirm))?$/)
      if (pathname === '/api/assistant/actions/records') data = [...cards.values()]
      else if (pathname === '/api/assistant/actions/prepare') {
        retries.push(request.postDataJSON().payload)
        data = candidate('retried', 'READY', 'AI_ASSISTED')
        cards.set(data.id, data)
      }
      else if (action && cards.has(action[1])) {
        const card = cards.get(action[1])
        if (request.method() === 'PATCH') {
          saves.push(request.postDataJSON().payload.recordDraft)
          data = { ...card, payload: request.postDataJSON().payload, version: card.version + 1 }
          cards.set(card.id, data)
        } else if (action[2]) {
          data = { ...card, state: 'SUCCEEDED', version: card.version + 1, result: { outcome: 'SAVED_ONLY_FALLBACK' } }
          cards.set(card.id, data)
        } else data = card
      } else if (pathname === '/api/mirror') data = profile
      else if (pathname === '/api/mirror/snapshots') data = { items: [profile], hasMore: false }
      else if (pathname === '/api/mirror/snapshot-months') data = months
      else if (pathname === '/api/mirror/generate-monthly') {
        calls.push(url.searchParams.get('month'))
        data = profile
      } else if (pathname === '/api/mirror/stats') data = {}
      await route.fulfill({ json: { code: 200, data } })
    })

    await page.goto(origin + '/records')
    const fallback = await openCandidate(page, 'fallback')
    const retry = fallback.getByRole('button', { name: '重新整理', exact: true })
    assert.ok(await contrast(retry, 'button') >= 4.5, 'retry text is legible on its actual surface')
    assert.equal(await fallback.getByText('分类、标签与联想检索', { exact: true }).count(), 0)
    assert.equal(await fallback.getByRole('textbox').count(), 0, 'save-only shows what will actually be saved')
    assert.equal(await fallback.locator('.workspace-original-sheet p').textContent(), original)
    assert.ok(await fallback.locator('.workspace-toolbar-actions button').evaluateAll(buttons =>
      buttons.every(button => {
        const rect = button.getBoundingClientRect()
        return rect.left >= 0 && rect.right <= innerWidth && rect.height >= 44
      })), 'review actions remain reachable on narrow screens')
    await page.screenshot({ path: join(output, 'save-fallback-' + width + '.png') })
    await fallback.getByRole('button', { name: '确认仅保存', exact: true }).click()
    await fallback.waitFor({ state: 'hidden' })
    assert.equal(saves[0].mode, 'ONLY_SAVE')
    assert.equal(saves[0].rawContent, original)

    const only = await openCandidate(page, 'only')
    await only.getByRole('button', { name: '确认仅保存', exact: true }).waitFor()
    assert.equal(await only.getByRole('button', { name: '重新整理', exact: true }).count(), 0)
    await only.getByRole('button', { name: /返回/ }).first().click()
    await only.waitFor({ state: 'hidden' })

    const failed = await openCandidate(page, 'failed')
    const retryFailed = failed.getByRole('button', { name: '重新整理', exact: true })
    await retryFailed.waitFor()
    await failed.getByText(/午休沿河走了十分钟/).waitFor()
    await page.screenshot({ path: join(output, 'failed-' + width + '.png') })
    await retryFailed.click()
    await failed.getByRole('button', { name: '确认保存', exact: true }).waitFor()
    assert.equal(retries[0].rawContent, original)
    assert.equal(retries[0].mode, 'AI_ASSISTED')
    await failed.getByRole('button', { name: /返回/ }).first().click()
    await failed.waitFor({ state: 'hidden' })

    const assisted = await openCandidate(page, 'assisted')
    const arrow = assisted.locator('summary').filter({ hasText: '查看原始输入' })
    await arrow.focus()
    assert.equal(await arrow.evaluate(el => getComputedStyle(el).listStyleType), 'none', 'disclosure hides the native marker')
    const closedAngle = await arrow.evaluate(el => getComputedStyle(el, '::after').transform)
    await page.keyboard.press('Enter')
    assert.ok(await arrow.evaluate(el => el.parentElement.open))
    assert.notEqual(await arrow.evaluate(el => getComputedStyle(el, '::after').transform), closedAngle)
    await page.screenshot({ path: join(output, 'review-disclosure-' + width + '.png') })

    await page.goto(origin + '/mirror')
    if (width < 900) {
      const disclosure = page.locator('.mobile-archive-details summary')
      await disclosure.waitFor()
      assert.equal(await disclosure.evaluate(el => getComputedStyle(el).listStyleType), 'none')
      await disclosure.click()
    }
    const archive = page.locator('.ghost-card')
    const heading = archive.locator('.ghost-head')
    await heading.waitFor()
    assert.ok(await contrast(heading, '.ghost-card') >= 4.5, 'archive title is legible')
    const archiveGeometry = await archive.evaluate(el => {
      const { left, right } = el.getBoundingClientRect()
      return { left, right, bodyWidth: document.documentElement.clientWidth }
    })
    assert.ok(archiveGeometry.left >= 0 && archiveGeometry.right <= archiveGeometry.bodyWidth + 1)
    await archive.scrollIntoViewIfNeeded()
    await page.screenshot({ path: join(output, 'snapshot-archive-' + width + '.png') })
    const month = archive.getByRole('combobox', { name: '选择要生成月度画像的月份' })
    await month.click()
    await page.getByRole('option', { name: '2026年10月' }).click()
    await archive.getByRole('button', { name: /新建版本/ }).click()
    assert.deepEqual(calls, [], 'generation requires explicit confirmation')
    await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/api/mirror/generate-monthly'),
      page.getByRole('button', { name: '确认生成', exact: true }).click(),
    ])
    assert.deepEqual(calls, ['2026-10'])
    assert.deepEqual(errors, [])
    await page.close()
    console.log(`PASS ${width}×${height}: failed and save-only review, keyboard disclosure, and confirmed archive generation.`)
  }
} finally {
  await browser?.close()
  await server.close()
}
