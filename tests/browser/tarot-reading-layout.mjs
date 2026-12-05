import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const catalog = JSON.parse(await readFile(new URL('../../src/preview/tarotCatalog.json', import.meta.url), 'utf8'))
const question = '明天的招聘会是否顺利？'
const paragraph = '先明确目标岗位、路线和希望了解的问题。现场沟通时，讲清楚自己的经历，也留意对方的实际需求。把能提前准备的事列出来，再逐一核对。'
const base = process.env.TAROT_UI_URL || 'http://127.0.0.1:4192'
const screenshots = '.verify/tarot-reading-layout'
const responses = {
  '/api/records': [],
  '/api/tarot/cards': { cards: catalog, catalogVersion: 'v2' },
  '/api/tarot/daily': { serverDate: '2026-12-05', draw: null },
  '/api/tarot/preferences': { diaryEnabled: true, diaryDays: 7, version: 0 },
  '/api/tarot/collection': { activeCount: 78, unlockedCount: 0, entries: [] },
  '/api/tarot/readings/latest': { readingId: 'reading-1', cardId: 'swords-king', orientation: 'reversed', latestAnalysisId: 'analysis-1' },
  '/api/tarot/analyses/analysis-1': { analysisId: 'analysis-1', status: 'completed', question, text: Array(12).fill(paragraph).join('\n\n'), sources: [], notices: [] },
}

await mkdir(screenshots, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  for (const [width, height, reducedMotion] of [[1100, 860, 'no-preference'], [1440, 600, 'reduce'], [390, 844, 'no-preference']]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(() => {
      localStorage.setItem('mirror_token', 'tarot-layout-test')
      localStorage.setItem('mirror_user', JSON.stringify({ id: 'tarot-layout-test', username: '验收账号' }))
    })
    await page.route('**/api/**', route => route.fulfill({
      json: { code: 200, data: responses[new URL(route.request().url()).pathname] ?? {} },
    }))

    await page.goto(`${base}/tarot`)
    await page.getByRole('button', { name: '问一问', exact: true }).click()
    const content = page.locator('.tarot-content')
    const panel = page.getByRole('region', { name: '问题解读' })
    const card = page.getByRole('button', { name: '放大欣赏宝剑国王' })
    await panel.locator('.reading-text').waitFor()
    await card.locator('img').evaluate(img => img.decode())
    const initialWidth = await card.evaluate(el => el.offsetWidth)
    await page.screenshot({ path: `${screenshots}/question-${width}.png` })

    await content.evaluate(el => {
      const panel = el.querySelector('.tarot-reading')
      el.scrollTop += panel.getBoundingClientRect().top - el.getBoundingClientRect().top - 205
    })
    if (width >= 1000) {
      await page.waitForFunction(width => {
        const current = document.querySelector('.question-stage .tarot-card').offsetWidth
        return current <= 132 && current < width * .62
      }, initialWidth, { timeout: 2000 }).catch(async error => {
        await page.screenshot({ path: `${screenshots}/overlap-${width}.png` })
        throw error
      })
      await card.evaluate(el => Promise.all(el.parentElement.getAnimations().map(animation => animation.finished)))
      const [cardBox, panelBox, stageBox, headingBox] = await Promise.all([
        card.boundingBox(), panel.boundingBox(), page.locator('.question-stage').boundingBox(), panel.getByRole('heading').boundingBox(),
      ])
      assert.ok(panelBox.width >= stageBox.width - 24, 'the reading spans both desktop columns')
      assert.ok(cardBox.x < panelBox.x + panelBox.width / 3, 'compact card is near the left of the reading')
      assert.ok(cardBox.y >= 0 && cardBox.y + cardBox.height >= panelBox.y - 12, 'compact card meets the top of the reading')
      assert.ok(cardBox.y + cardBox.height < headingBox.y, 'card cannot cover the reading heading')
      assert.equal(await page.locator('.question-stage .stage-note').isVisible(), false)
      assert.equal(await page.getByRole('button', { name: /为另一个问题抽牌/ }).isVisible(), false)
      assert.equal(await card.locator('.card-caption').isVisible(), false)
      assert.equal(await card.locator('.tarot-art.reversed').count(), 1)
      await page.screenshot({ path: `${screenshots}/reading-${width}.png` })

      const initialTransform = await card.evaluate(el => getComputedStyle(el).transform)
      await card.hover()
      if (reducedMotion === 'reduce') {
        assert.equal(await card.evaluate(el => getComputedStyle(el).transform), initialTransform)
      } else {
        await page.waitForFunction(() => getComputedStyle(document.querySelector('.question-stage .tarot-card')).transform.startsWith('matrix3d('))
        await page.screenshot({ path: `${screenshots}/hover-${width}.png` })
      }
      await card.click()
      await page.getByRole('dialog', { name: '欣赏宝剑国王' }).waitFor()
      await page.keyboard.press('Escape')
      await page.mouse.move(0, 0)
      await content.evaluate(el => { el.scrollTop += el.clientHeight * .65 })
      const deepCard = await card.boundingBox()
      assert.ok(deepCard.y + deepCard.height <= 0, 'the card scrolls away before the lower paragraphs')
      await content.evaluate(el => { el.scrollTop = 0 })
      await page.waitForFunction(width => Math.abs(document.querySelector('.question-stage .tarot-card').offsetWidth - width) <= 1, initialWidth)
      assert.equal(await page.getByRole('button', { name: /为另一个问题抽牌/ }).isVisible(), true)
    } else {
      assert.equal(await card.evaluate(el => el.offsetWidth), initialWidth)
      assert.notEqual(await card.evaluate(el => getComputedStyle(el.closest('.card-stage')).position), 'sticky')
      assert.equal(await card.count(), 1)
      await page.screenshot({ path: `${screenshots}/reading-${width}.png` })
    }
    assert.deepEqual(errors, [])
    console.log(`PASS tarot reading layout ${width}×${height} (${reducedMotion})`)
    await page.close()
  }
} finally {
  await browser.close()
}
