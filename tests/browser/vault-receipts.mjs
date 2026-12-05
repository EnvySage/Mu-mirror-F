import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.VAULT_UI_URL || 'http://127.0.0.1:4194'
const width = Number(process.env.VAULT_TEST_WIDTH || 1100)
const screenshots = '.verify/vault-receipts'
await mkdir(screenshots, { recursive: true })
const items = [
  { id: 1, kind: 'image', originalName: '普通图片.png', fileType: 'png', digestStatus: 'extracted', description: '普通图片', paymentReceipt: false },
  { id: 2, kind: 'image', originalName: '支付截图.png', fileType: 'png', digestStatus: 'extracted', description: '付款凭证', paymentReceipt: true },
]
let confirmCount = 0

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width, height: 850 }, reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    localStorage.setItem('mirror_token', 'vault-ui-fixture')
    localStorage.setItem('mirror_user', JSON.stringify({ id: 'vault-fixture', username: '本地测试' }))
  })
  await page.route('**/api/**', route => {
    const { pathname } = new URL(route.request().url())
    let data = {}
    if (pathname === '/api/vault') data = items
    if (pathname === '/api/records' || pathname.endsWith('/chunks')) data = []
    if (pathname === '/api/vault/1/confirm') {
      const updated = route.request().postDataJSON()
      items[0] = { ...items[0], description: updated.description, paymentReceipt: updated.paymentReceipt,
        digestStatus: ++confirmCount === 1 ? 'extracted' : 'confirmed' }
      data = items[0]
    }
    return route.fulfill({ json: { code: 200, data } })
  })
  await page.goto(`${base}/vault`)
  const ordinary = page.locator('[data-object-id="1"]')
  const payment = page.locator('[data-object-id="2"]')
  await ordinary.waitFor()
  assert.equal(await payment.count(), 0)
  const cardWidth = (await ordinary.boundingBox()).width
  await ordinary.getByRole('button', { name: '补确认' }).click()
  const editor = page.getByRole('dialog', { name: '补确认资产' })
  await editor.waitFor()
  assert.equal((await ordinary.boundingBox()).width, cardWidth)
  await editor.getByRole('textbox', { name: '描述' }).fill('已更新的图片说明')
  const confirm = editor.getByRole('button', { name: '确认，让它可被检索' })
  await confirm.click()
  await editor.getByRole('status').waitFor()
  assert.equal(await editor.getByRole('status').innerText(), '资料已保存，暂未建立检索索引，请稍后重试')
  assert.equal(await editor.isVisible(), true)
  assert.match(await ordinary.innerText(), /待确认/)
  await page.screenshot({ path: `${screenshots}/confirm-${width}.png` })
  await editor.getByRole('checkbox', { name: '归入支付凭证' }).check()
  await confirm.click()
  await page.getByText('已可检索', { exact: true }).waitFor()
  await editor.waitFor({ state: 'hidden' })
  await payment.waitFor()
  assert.match(await ordinary.innerText(), /已可检索/)
  await page.getByRole('button', { name: '普通资产' }).click()
  await page.getByText('这个分类下还没有文件', { exact: true }).waitFor()
  assert.equal(await page.locator('[data-object-source="asset"]').count(), 0)
  await page.getByRole('button', { name: '支付凭证' }).click()
  assert.equal(await page.locator('[data-object-source="asset"]').count(), 2)
  await page.screenshot({ path: `${screenshots}/payments-${width}.png` })
  console.log('PASS receipt grouping, stable card layout, failed index state and successful retry')
} finally {
  await browser.close()
}
