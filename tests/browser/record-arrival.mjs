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

    await page.goto(origin + '/records', { waitUntil: 'domcontentloaded', timeout: 30000 })
    const list = page.locator('.records-main')
    await list.locator('[data-object-source="record"][data-object-id="596"]').waitFor()
    const savedRow = list.locator(`[data-object-source="record"][data-object-id="${persistedId}"]`)
    assert.equal(await savedRow.count(), 0, 'the server has not published the new record to this list yet')
    const contentType = page.getByRole('combobox', { name: '按内容类型筛选' })
    if (filter) {
      const filterSheet = page.getByRole('region', { name: '筛选记录', exact: true })
      const filterToggle = page.locator('.record-filter-toggle')
      if (width < 900) await filterToggle.click()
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
        await filterToggle.click()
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

async function verifyReanalysis(browser, origin, width) {
  const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const texts = ['今天试了相机。', '午饭吃晚了。', '多练了一会琴。']
  const rawContent = texts.join('\n')
  let card = candidate(reviewId, 'AI_ASSISTED', rawContent, {
    rawContent, finalContent: rawContent, preparationStatus: 'READY', mode: 'AI_ASSISTED', indexPolicyVersion: 1,
    segments: texts.map((text, index) => ({ text, draftId: `before-${index}`, title: `原分析 ${index + 1}`,
      contentType: 'note', memoryEnabled: index !== 2, embeddingEnabled: index !== 2 })),
  })
  const attempts = []
  let confirmed = false
  const finalParts = [texts[0], '午饭吃晚了。\n因此多练了一会琴。']
  try {
    await page.addInitScript(() => {
      localStorage.setItem('mirror_token', 'reanalysis-fixture')
      localStorage.setItem('mirror_user', JSON.stringify({ id: 'reanalysis-fixture', username: '记录验收' }))
    })
    await page.route(url => url.origin === origin && url.pathname.startsWith('/api/'), async route => {
      const request = route.request()
      const { pathname } = new URL(request.url())
      let data = []
      if (pathname === '/api/assistant/actions/records') data = [card]
      if (pathname === `/api/assistant/actions/${reviewId}`) {
        if (request.method() === 'PATCH') {
          const { expectedVersion, payload } = request.postDataJSON()
          assert.equal(expectedVersion, card.version)
          if (payload.reanalyzeSegments) {
            attempts.push(payload.reanalyzeSegments)
            card = { ...card, version: card.version + 1, preparationStatus: 'RUNNING', payload: {
              ...card.payload, recordDraft: { ...card.payload.recordDraft, preparationStatus: 'REANALYZING',
                finalContent: payload.reanalyzeSegments.map(item => item.text).join('\n'),
                segments: payload.reanalyzeSegments.map((item, i) => ({ ...item, draftId: `after-${attempts.length}-${i}` })),
              },
            } }
          } else {
            assert.deepEqual(payload.recordDraft.segments.map(s => s.text), finalParts)
            assert.equal(payload.recordDraft.rawContent, rawContent)
            card = { ...card, version: card.version + 1, payload }
          }
        }
        data = card
      }
      if (pathname === `/api/assistant/actions/${reviewId}/confirm`) {
        confirmed = true
        card = { ...card, version: card.version + 1, state: 'SUCCEEDED', result: { recordId: 597 } }
        data = card
      }
      await route.fulfill({ json: { code: 200, data } })
    })
    const workspace = page.locator('.review-workspace')
    const picker = workspace.locator('.record-segment-picker button')
    const open = () => page.locator(`[data-workflow-id="${reviewId}"]`).click()
    const confirm = workspace.getByRole('button', { name: '确认保存', exact: true })
    const reanalyze = workspace.getByRole('button', { name: '按当前分段重新分析', exact: true })
    const merge = workspace.getByRole('button', { name: '合并第 2、3 段' })
    const running = workspace.getByRole('heading', { name: '正在按当前分段重新分析' })
    await page.goto(origin + '/records', { waitUntil: 'domcontentloaded', timeout: 30000 })
    await open()
    await picker.nth(2).click()
    await merge.click()
    assert.equal(await picker.count(), 2)
    assert.equal(await confirm.isDisabled(), true)
    await workspace.getByRole('button', { name: '撤销合并' }).click()
    assert.equal(await picker.count(), 3)
    await merge.click()
    await workspace.getByLabel('片段文字').fill(finalParts[1])
    await reanalyze.click()
    await running.waitFor()
    card = { ...card, version: card.version + 1, preparationStatus: 'FAILED' }
    await workspace.getByText('重新分析失败，已保留这次编辑。').waitFor()
    await page.reload()
    await open()
    assert.equal(await picker.count(), 2)
    await reanalyze.click()
    await running.waitFor()
    const analyzed = card.payload.recordDraft
    card = { ...card, version: card.version + 1, preparationStatus: 'READY', payload: {
      ...card.payload, recordDraft: { ...analyzed, preparationStatus: 'READY', segments: analyzed.segments.map((item, i) => ({
        ...item, title: i === 0 ? '试相机' : '饭前多练琴', contentType: 'note',
      })) },
    } }
    await workspace.getByRole('heading', { name: '试相机' }).waitFor()
    assert.equal(await picker.count(), 2)
    await picker.nth(1).click()
    assert.equal(await workspace.getByLabel('片段文字').inputValue(), finalParts[1])
    await workspace.locator('.record-detail-tools button').first().click()
    assert.equal(await workspace.getByPlaceholder('输入片段标题').inputValue(), '饭前多练琴')
    await confirm.click()
    await workspace.waitFor({ state: 'hidden' })
    assert.ok(confirmed)
    assert.deepEqual(attempts.map(items => items.map(item => [item.text, item.memoryEnabled, item.embeddingEnabled])), [
      [[finalParts[0], true, true], [finalParts[1], false, false]], [[finalParts[0], true, true], [finalParts[1], false, false]],
    ])
    assert.deepEqual(errors, [])
    console.log(`PASS locked reanalysis with undo, retry and final confirmation at ${width}px`)
  } finally {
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
  for (const width of [1440, 390]) await verifyReanalysis(browser, origin, width)
} finally {
  await browser?.close()
  await server.close()
  await rm(cacheDir, { recursive: true, force: true })
}
