// Starts its own loopback Vite instance and intercepts all API calls with a synthetic account.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'vite'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
process.env.VITE_DEMO_PREVIEW = 'false'
process.env.VITE_API_BASE_URL = '/api'
process.env.VITE_API_TARGET = 'http://127.0.0.1:9'
const cacheDir = await mkdtemp(join(tmpdir(), 'mirror-record-arrival-'))
const server = await createServer({ mode: 'development', cacheDir, server: { host: '127.0.0.1', port: 0 } })

const createdAt = new Date().toISOString()
const original = '这条验收日记保存后应该立刻出现在记录页。'
const earlier = { id: 596, status: 'done', content: '已经在列表里的日记。', createdAt, chunks: [] }
const reviewId = 'arrival-test-review'
const writeId = 'arrival-test-write'

function candidate(id, mode, rawContent, draft) {
  return {
    id, kind: 'record.create', state: 'PENDING', version: 1, createdAt, preparationStatus: 'READY',
    payload: { mode, rawContent, ...(draft ? { recordDraft: draft } : {}) },
  }
}

async function verify(browser, origin, scenario) {
  const { trigger, filter, width } = scenario
  const organizing = trigger === 'organize'
  const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(6000)
  const errors = []
  const persistedId = 597
  let persistedRecord
  let confirmations = 0
  let preparations = 0
  let heldOldList = false
  let releaseOldList
  const oldList = new Promise(resolve => { releaseOldList = resolve })
  page.on('pageerror', error => errors.push(error.message))
  const cards = new Map()
  if (trigger === 'review') {
    cards.set(reviewId, candidate(reviewId, 'AI_ASSISTED', original, {
      rawContent: original, finalContent: original, mode: 'AI_ASSISTED', preparationStatus: 'READY', indexPolicyVersion: 1,
      segments: [{ draftId: 'arrival-test-segment', text: original, title: '用于验收的新日记', contentType: 'note', memoryEnabled: true }],
    }))
  }

  function commit(card) {
    const assisted = card.payload.mode === 'AI_ASSISTED'
    const content = card.payload.rawContent
    persistedRecord = {
      id: persistedId, status: assisted ? 'done' : 'record_only', content, createdAt,
      chunks: assisted ? [{ id: 800, segment: content, metadata: { contentType: 'note', title: '用于验收的新日记' } }] : [],
    }
    const saved = { ...card, version: card.version + 1, state: 'SUCCEEDED', result: { recordId: persistedId } }
    cards.set(card.id, saved)
    return saved
  }

  try {
    await page.addInitScript(() => {
      localStorage.setItem('mirror_token', 'record-arrival-test-token')
      localStorage.setItem('mirror_user', JSON.stringify({ id: 'record-arrival-fixture', username: '记录验收' }))
    })
    await page.route(url => url.origin === origin && url.pathname.startsWith('/api/'), async route => {
      const request = route.request()
      const url = new URL(request.url())
      const { pathname } = url
      const action = pathname.match(/^\/api\/assistant\/actions\/([^/]+)(?:\/(confirm))?$/)
      const responseHeaders = {}
      let data = []
      if (pathname === '/api/records') {
        const contentType = url.searchParams.get('contentType')
        if (trigger === 'review' && contentType === 'note' && !heldOldList) {
          heldOldList = true
          await oldList
          responseHeaders['x-record-arrival-stale'] = '1'
          data = [earlier]
        } else {
          data = persistedRecord && contentType !== 'learning' ? [persistedRecord, earlier] : [earlier]
        }
      } else if (pathname === `/api/records/${persistedId}`) {
        // Keep the detail request in flight while the workspace closes.
        await delay(300)
        data = persistedRecord
      } else if (pathname === '/api/settings') {
        data = { defaultRecordMode: 'ONLY_SAVE', aiProtocol: 'openai', aiApiKey: 'synthetic-only', aiModel: 'fixture' }
      } else if (pathname === '/api/assistant/actions/records') {
        data = [...cards.values()]
      } else if (pathname === '/api/assistant/actions/prepare') {
        preparations++
        const { rawContent, mode } = request.postDataJSON().payload
        assert.equal(rawContent, original)
        assert.equal(mode, organizing ? 'AI_ASSISTED' : 'ONLY_SAVE')
        const prepared = candidate(writeId, mode, rawContent)
        if (organizing) prepared.preparationStatus = 'RUNNING'
        cards.set(writeId, prepared)
        data = trigger === 'replayed' ? commit(prepared) : prepared
      } else if (action && cards.has(action[1])) {
        const current = cards.get(action[1])
        if (action[2]) {
          confirmations++
          data = commit(current)
        } else if (request.method() === 'PATCH') {
          data = { ...current, version: current.version + 1, payload: request.postDataJSON().payload }
          cards.set(current.id, data)
        } else data = current
      }
      await route.fulfill({ headers: responseHeaders, json: { code: 200, data } })
    })

    await page.goto(origin + '/records')
    const list = page.locator('.records-main')
    await list.locator('[data-object-source="record"][data-object-id="596"]').waitFor()
    const savedRow = list.locator(`[data-object-source="record"][data-object-id="${persistedId}"]`)
    assert.equal(await savedRow.count(), 0, 'the server has not published the new record to this list yet')
    const contentType = page.getByRole('combobox', { name: '按内容类型筛选' })
    if (filter) {
      const filterSheet = page.getByRole('dialog', { name: '筛选记录', exact: true })
      if (width < 900) await page.getByRole('button', { name: '筛选', exact: true }).click()
      await Promise.all([
        page.waitForResponse(response => {
          const { pathname, searchParams } = new URL(response.url())
          return pathname === '/api/records' && searchParams.get('contentType') === 'learning'
        }),
        width < 900
          ? filterSheet.getByRole('group', { name: '内容类型', exact: true }).getByRole('button', { name: '学习', exact: true }).click()
          : contentType.selectOption('learning'),
      ])
      if (width < 900) {
        await filterSheet.getByRole('button', { name: '完成', exact: true }).click()
        await filterSheet.waitFor({ state: 'hidden' })
      }
    } else if (trigger === 'review') {
      await Promise.all([
        page.waitForRequest(request => {
          const { pathname, searchParams } = new URL(request.url())
          return pathname === '/api/records' && searchParams.get('contentType') === 'note'
        }),
        contentType.selectOption('note'),
      ])
    }
    let confirm
    let dialog
    if (trigger === 'review') {
      await page.locator(`[data-workflow-id="${reviewId}"]`).click()
      dialog = page.locator('.review-workspace')
      confirm = dialog.getByRole('button', { name: '确认保存', exact: true })
    } else {
      await page.locator('.records-page .record-capture').click()
      dialog = page.locator('.write-modal')
      await dialog.getByRole('textbox').fill(original)
      if (organizing) await dialog.getByRole('radio', { name: /AI 帮我整理/ }).check()
      confirm = dialog.getByRole('button', { name: organizing ? '交给 AI，返回列表' : '仅保存', exact: true })
    }
    await confirm.waitFor()
    const documentStartedAt = await page.evaluate(() => performance.timeOrigin)
    await confirm.click()
    await dialog.waitFor({ state: 'hidden' })
    if (filter) {
      const reveal = page.getByRole('button', { name: '查看新记录', exact: true })
      await reveal.waitFor()
      assert.equal(await savedRow.count(), 0, 'saving retains the selected content-type filter')
      await reveal.click()
    }
    if (organizing) {
      await list.locator(`[data-workflow-id="${writeId}"][data-phase="preparing"]`).waitFor({ timeout: 2500 })
      assert.equal(await savedRow.count(), 0, 'preparing with AI produces a candidate, not a saved diary')
    } else {
      await savedRow.waitFor({ timeout: 2500 })
      if (trigger === 'review') {
        const staleResponse = page.waitForResponse(response => response.headers()['x-record-arrival-stale'] === '1')
        releaseOldList()
        await (await staleResponse).finished()
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      }
      assert.equal(await savedRow.count(), 1, 'one saved row remains after refreshing the existing list')
    }
    assert.equal(confirmations, trigger === 'replayed' || organizing ? 0 : 1)
    assert.equal(preparations, trigger === 'review' ? 0 : 1)
    assert.equal(await page.evaluate(() => performance.timeOrigin), documentStartedAt, 'the existing records document stays mounted throughout the save')
    assert.deepEqual(errors, [])
    console.log(`PASS ${trigger}${filter ? ' with content-type filter' : ''} at ${width}px`)
  } finally {
    releaseOldList()
    await page.close()
  }
}

let browser
try {
  await server.listen()
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  for (const scenario of [
    { trigger: 'review', width: 1440 },
    { trigger: 'write', width: 390 },
    { trigger: 'replayed', width: 390 },
    { trigger: 'write', width: 390, filter: true },
    { trigger: 'organize', width: 390 },
  ]) {
    await verify(browser, origin, scenario)
  }
} finally {
  await browser?.close()
  await server.close()
  await rm(cacheDir, { recursive: true, force: true })
}
