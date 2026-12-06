import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
process.env.VITE_DEMO_PREVIEW = 'false'
process.env.VITE_API_BASE_URL = '/api'
process.env.VITE_API_TARGET = 'http://127.0.0.1:9'
const cacheDir = await mkdtemp(join(tmpdir(), 'mirror-diary-markdown-'))
const server = await createServer({ mode: 'development', cacheDir, server: { host: '127.0.0.1', port: 0 } })
const output = process.env.MIRROR_DIARY_MARKDOWN_OUTPUT || '.verify/diary-markdown'
const stamp = new Date().toISOString()
const reviewId = 'diary-image-review'
const diaryId = 90
const principal = 'diary-markdown-test-token'
const entry = '# 旧日记\n大胆记录 **今天**。\n![已有图](vault:42)\n![外链](https://example.invalid/photo.webp)'
const record = { id: diaryId, status: 'record_only', content: entry, createdAt: stamp, chunks: [] }

async function verify(browser, origin, width) {
  const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(9000)
  const issues = []
  const privateRequests = []
  const outsideRequests = []
  const reviewRaw = '待审核正文\n![选错的图](vault:43)'
  const asset = { id: 42, diaryImageId: '42', originalName: '已有图.webp', kind: 'image', category: 'diary',
    fileType: 'webp', digestStatus: 'skipped', hasThumbnail: true, diaryRecordId: diaryId, diaryTitle: '旧日记', diaryDate: '2026-12-06', createdAt: stamp }
  let card = {
    id: reviewId, kind: 'record.create', state: 'PENDING', version: 1, preparationStatus: 'READY', createdAt: stamp,
    payload: { rawContent: reviewRaw, mode: 'AI_ASSISTED', recordDraft: {
      rawContent: reviewRaw, finalContent: '待审核正文', mode: 'AI_ASSISTED', preparationStatus: 'READY',
      indexPolicyVersion: 1, segments: [{ draftId: 'first', text: '待审核正文', title: '检查图片的日记', contentType: 'note', memoryEnabled: false }],
    } },
  }
  let uploaded = 0
  let edited = 0
  let sample
  page.on('pageerror', error => issues.push(error.message))
  page.on('request', request => {
    if (new URL(request.url()).hostname === 'example.invalid') outsideRequests.push(request.url())
  })
  await page.addInitScript(token => {
    localStorage.setItem('mirror_token', token)
    localStorage.setItem('mirror_user', JSON.stringify({ id: 'diary-image-fixture', username: '验收' }))
  }, principal)
  await page.route(url => url.origin === origin && url.pathname.startsWith('/api/'), async route => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    const method = request.method()
    let data = []
    if (pathname === '/api/records') data = [record]
    else if (pathname === '/api/records/' + diaryId) data = record
    else if (pathname === '/api/settings') data = { defaultRecordMode: 'ONLY_SAVE' }
    else if (pathname === '/api/vault') data = [asset]
    else if (pathname === '/api/vault/upload') {
      uploaded++
      assert.equal(request.headers().authorization, 'Bearer ' + principal)
      const upload = request.postDataBuffer().toString('latin1')
      assert.match(upload, /name="thumbnail"; filename="thumbnail.webp"/)
      assert.match(upload, /name="category"\r\n\r\ndiary/)
      data = { ...asset, id: 43 + uploaded, diaryImageId: String(43 + uploaded) }
    } else if (/^\/api\/vault\/\d+\/(?:thumbnail|preview)$/.test(pathname)) {
      assert.equal(request.headers().authorization, 'Bearer ' + principal)
      privateRequests.push(pathname)
      return route.fulfill({ contentType: 'image/webp', body: sample })
    } else if (/^\/api\/vault\/\d+$/.test(pathname)) {
      if (method === 'DELETE') data = {}
      else data = asset
    } else if (pathname === '/api/assistant/actions/records') data = [card]
    else if (pathname === '/api/assistant/actions/' + reviewId) {
      if (method === 'PATCH') {
        edited++
        const body = request.postDataJSON()
        assert.equal(body.expectedVersion, card.version)
        assert.match(body.payload.diaryImageContent, /^待审核正文/)
        card = { ...card, version: card.version + 1, payload: {
          ...card.payload, rawContent: body.payload.diaryImageContent, recordDraft: { ...card.payload.recordDraft, rawContent: body.payload.diaryImageContent },
        } }
      }
      data = card
    }
    await route.fulfill({ json: { code: 200, data } })
  })

  try {
    await page.goto(origin + '/records')
    await page.addStyleTag({ content: '.batch-overlay{display:none!important}' })
    const png = Buffer.from(await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 56
      canvas.height = 28
      const graphics = canvas.getContext('2d')
      graphics.fillStyle = '#315173'
      graphics.fillRect(0, 0, 56, 28)
      graphics.fillStyle = '#e4ff63'
      graphics.fillRect(28, 14, 28, 14)
      return canvas.toDataURL('image/png').split(',')[1]
    }), 'base64')
    sample = Buffer.from(await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 56
      canvas.height = 28
      canvas.getContext('2d').fillStyle = '#154584'
      canvas.getContext('2d').fillRect(0, 0, 56, 28)
      return canvas.toDataURL('image/webp').split(',')[1]
    }), 'base64')

    const encoding = await page.evaluate(async () => {
      const { prepareDiaryImage } = await import('/src/utils/diaryImageEncoding.js')
      const canvas = document.createElement('canvas')
      canvas.width = 300
      canvas.height = 600
      const context = canvas.getContext('2d')
      context.fillStyle = '#142f60'
      context.fillRect(0, 0, 300, 600)
      const rawJpeg = new Uint8Array(await (await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg'))).arrayBuffer())
      const rotateRight = new Uint8Array([
        255, 225, 0, 34, 69, 120, 105, 102, 0, 0, 73, 73, 42, 0, 8, 0, 0, 0,
        1, 0, 18, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0,
      ])
      const oriented = await prepareDiaryImage(new File([rawJpeg.slice(0, 2), rotateRight, rawJpeg.slice(2)], 'portrait.jpg', { type: 'image/jpeg' }))
      const main = await createImageBitmap(oriented.file)
      const thumb = await createImageBitmap(oriented.thumbnail)
      const dimensions = [main.width, main.height, thumb.width, thumb.height]
      main.close()
      thumb.close()

      context.clearRect(0, 0, 300, 600)
      const transparent = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
      const alpha = await prepareDiaryImage(new File([transparent], 'transparent.png', { type: 'image/png' }))
      const reloaded = await createImageBitmap(alpha.file)
      context.drawImage(reloaded, 0, 0)
      reloaded.close()
      return { dimensions, type: oriented.thumbnail.type, alpha: context.getImageData(0, 0, 1, 1).data[3], mainBytes: oriented.file.size }
    })
    assert.deepEqual(encoding.dimensions, [600, 300, 400, 200])
    assert.equal(encoding.type, 'image/webp')
    assert.equal(encoding.alpha, 0)
    assert.ok(encoding.mainBytes <= 2 * 1024 * 1024)


    const row = page.locator('[data-object-source="record"][data-object-id="' + diaryId + '"]')
    assert.equal(await row.locator('img').count(), 0)
    assert.equal((await row.innerText()).includes('vault:'), false)
    await row.click()
    const detail = page.getByRole('dialog', { name: '记录详情' })
    await detail.getByRole('heading', { name: '旧日记' }).waitFor()
    await detail.locator('img[alt="已有图"][src^="blob:"]').waitFor()
    await detail.locator('img[alt="已有图"]').click()
    const zoomed = page.getByRole('dialog', { name: '已有图' })
    await zoomed.locator('img[src^="blob:"]').waitFor()
    const zoomedBox = await zoomed.boundingBox()
    assert.ok(Math.abs(zoomedBox.x + zoomedBox.width / 2 - width / 2) <= 2)
    assert.ok(Math.abs(zoomedBox.y + zoomedBox.height / 2 - 422) <= 2)
    await page.keyboard.press('Escape')
    await zoomed.waitFor({ state: 'hidden' })
    await detail.getByRole('link', { name: '外链' }).waitFor()
    assert.equal(outsideRequests.length, 0)
    await detail.getByRole('button', { name: '返回' }).click()
    await detail.waitFor({ state: 'hidden' })

    await page.locator('.records-page .record-capture').click()
    const writer = page.locator('.write-modal')
    const writeText = writer.getByRole('textbox', { name: '日记内容' })
    await writeText.fill('今天留下一张图。')
    await writeText.evaluate(async element => {
      const canvas = document.createElement('canvas')
      canvas.width = 64
      canvas.height = 32
      canvas.getContext('2d').fillStyle = '#375f8c'
      canvas.getContext('2d').fillRect(0, 0, 64, 32)
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
      const clipboard = new DataTransfer()
      clipboard.items.add(new File([blob], '粘贴图.png', { type: 'image/png' }))
      element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true, cancelable: true }))
    })
    await writer.getByRole('button', { name: '移除图片 粘贴图.png' }).waitFor()
    await writer.locator('input[type=file]').setInputFiles({ name: '晚霞.png', mimeType: 'image/png', buffer: png })
    await writer.getByRole('button', { name: '移除图片 晚霞.png' }).waitFor()
    assert.equal((await writeText.inputValue()).includes('vault:'), false)
    assert.match(await writeText.inputValue(), /\[图片1\][\s\S]*\[图片2\]/)
    await writer.getByText('图片1', { exact: true }).waitFor()
    await writer.getByText('图片2', { exact: true }).waitFor()
    const attachmentBox = await writer.locator('.diary-attachment').first().boundingBox()
    const captionBox = await writer.locator('.diary-attachment-caption').first().boundingBox()
    const removeBox = await writer.getByRole('button', { name: '移除图片 粘贴图.png' }).boundingBox()
    assert.ok(captionBox.y + captionBox.height <= attachmentBox.y + attachmentBox.height + 1)
    assert.ok(removeBox.y + removeBox.height <= attachmentBox.y + attachmentBox.height + 1)
    await writer.getByRole('button', { name: '放大图片 粘贴图.png' }).click()
    const viewer = page.getByRole('dialog', { name: '查看日记图片' })
    await viewer.locator('img[src^="blob:"]').waitFor()
    const viewerBox = await viewer.boundingBox()
    assert.ok(Math.abs(viewerBox.x + viewerBox.width / 2 - width / 2) <= 2, 'image viewer is horizontally centered')
    assert.ok(Math.abs(viewerBox.y + viewerBox.height / 2 - 422) <= 2, 'image viewer is vertically centered')
    await viewer.getByRole('button', { name: '关闭', exact: true }).click()
    await viewer.waitFor({ state: 'hidden' })
    await writer.getByRole('button', { name: '预览', exact: true }).click()
    await writer.locator('.diary-editor-preview img[alt="粘贴图.png"][src^="blob:"]').waitFor()
    await writer.locator('.diary-editor-preview img[alt="晚霞.png"][src^="blob:"]').waitFor()
    if (await writer.boundingBox()) await page.screenshot({ path: join(output, 'write-' + width + '.png') })
    const overflow = await writer.evaluate(element => element.scrollWidth > element.clientWidth + 1)
    assert.equal(overflow, false)
    await writer.getByRole('button', { name: '继续编辑' }).click()
    const textbox = writer.getByRole('textbox', { name: '日记内容' })
    const withImages = await textbox.inputValue()
    await textbox.evaluate((element, index) => {
      element.focus()
      element.setSelectionRange(index, index)
    }, withImages.indexOf('[图片1]') + 3)
    await textbox.type('X')
    assert.equal(await textbox.inputValue(), withImages)
    assert.equal(await writer.locator('.diary-attachment').count(), 2)
    await textbox.evaluate(element => {
      const index = element.value.indexOf('[图片1]') + 3
      element.focus()
      element.setSelectionRange(index, index)
    })
    await textbox.press('Backspace')
    await writer.getByRole('button', { name: '移除图片 粘贴图.png' }).waitFor({ state: 'hidden' })
    assert.equal(await writer.locator('.diary-attachment').count(), 1)
    assert.equal((await textbox.inputValue()).includes('[图片2]'), false)
    await textbox.fill('只保留文字。')
    await writer.locator('.diary-attachment-list').waitFor({ state: 'hidden' })
    await textbox.fill(Array.from({ length: 6 }, (_, index) => '![图](vault:' + (100 + index) + ')').join('\n'))
    await writer.locator('input[type=file]').setInputFiles({ name: '第七张.png', mimeType: 'image/png', buffer: png })
    await writer.getByRole('alert').getByText('一篇日记最多添加 6 张图片，请少选几张').waitFor()
    assert.equal(uploaded, 2)
    await writer.getByRole('button', { name: '关闭写日记' }).click()
    await writer.waitFor({ state: 'hidden' })

    await page.locator('[data-workflow-id="' + reviewId + '"]').click()
    const review = page.locator('.review-workspace')
    const original = review.locator('.record-source')
    await original.getByText('查看原始输入', { exact: true }).click()
    assert.equal(await original.getByRole('button', { name: '插入图片' }).count(), 0)
    assert.equal(await original.getByRole('button', { name: /移除图片/ }).count(), 0)
    const bodyText = review.locator('.record-body-field textarea').first()
    await bodyText.waitFor()
    await bodyText.evaluate(async element => {
      const canvas = document.createElement('canvas')
      canvas.width = 64
      canvas.height = 32
      canvas.getContext('2d').fillStyle = '#5c7da2'
      canvas.getContext('2d').fillRect(0, 0, 64, 32)
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
      const clipboard = new DataTransfer()
      clipboard.items.add(new File([blob], '粘贴图.png', { type: 'image/png' }))
      element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true, cancelable: true }))
    })
    await review.getByRole('button', { name: '移除图片 粘贴图.png' }).waitFor()
    assert.equal(edited, 1)
    await review.getByRole('button', { name: '移除图片 选错的图' }).click()
    await review.getByRole('button', { name: '移除图片 选错的图' }).waitFor({ state: 'hidden' })
    assert.equal(edited, 2)
    await review.getByRole('button', { name: '移除图片 粘贴图.png' }).click()
    await review.getByRole('button', { name: '移除图片 粘贴图.png' }).waitFor({ state: 'hidden' })
    assert.equal(edited, 3)
    assert.equal(await bodyText.inputValue(), '待审核正文')
    await review.getByRole('button', { name: '返回', exact: false }).first().click()
    await review.waitFor({ state: 'hidden' })

    await page.goto(origin + '/vault')
    await page.getByRole('button', { name: '日记图片', exact: true }).click()
    await page.locator('[data-asset-id="42"] img[src^="blob:"]').waitFor()
    const assetFit = await page.locator('[data-asset-id="42"] .asset-cover-diary img').evaluate(element => {
      const image = element.getBoundingClientRect()
      const cover = element.parentElement.getBoundingClientRect()
      return { fit: getComputedStyle(element).objectFit, imageHeight: image.height, coverHeight: cover.height }
    })
    assert.equal(assetFit.fit, 'contain')
    assert.ok(assetFit.imageHeight <= assetFit.coverHeight + 1, 'thumbnail box stays inside the asset cover ' + JSON.stringify(assetFit))
    assert.equal(await page.locator('[data-asset-id="42"] .as-del').isDisabled(), true)
    await page.getByRole('button', { name: '预览 已有图.webp' }).click()
    await page.locator('.fpm-image-scroll img[src^="blob:"]').waitFor()
    await page.locator('.fpm-card').getByRole('link', { name: '查看对应日记' }).click()
    await page.waitForURL('**/records?record=90')
    await detail.getByRole('heading', { name: '旧日记' }).waitFor()
    assert.ok(privateRequests.includes('/api/vault/42/preview'))
    assert.ok(privateRequests.includes('/api/vault/42/thumbnail'))
    assert.deepEqual(issues, [])
    console.log('PASS diary Markdown, image upload cap, review edit and asset link at ' + width + 'px')
  } finally {
    await page.close()
  }
}

let browser
try {
  await mkdir(output, { recursive: true })
  await server.listen()
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  for (const width of [1440, 390]) await verify(browser, origin, width)
} finally {
  await browser?.close()
  await server.close()
  await rm(cacheDir, { recursive: true, force: true })
}

