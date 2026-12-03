import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.MIRROR_UI_URL || 'http://127.0.0.1:5198'
const screenshots = process.env.MIRROR_AUTH_SCREENSHOTS || '.verify/auth-feedback'
await mkdir(screenshots, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })

try {
  for (const [width, reducedMotion] of [[1280, 'no-preference'], [390, 'reduce']]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion })
    page.setDefaultTimeout(5000)
    await page.addInitScript(() => {
      if (sessionStorage.getItem('stale-session-fixture')) return
      sessionStorage.setItem('stale-session-fixture', '1')
      localStorage.setItem('mirror_token', 'stale-login-token')
    })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    let attempts = 0
    let expireSession = false
    const loginHeaders = []

    await page.route(url => url.pathname.startsWith('/api/'), async route => {
      const path = new URL(route.request().url()).pathname
      if (path === '/api/auth/login') {
        loginHeaders.push(route.request().headers().authorization)
        attempts += 1
        if (attempts <= 2) {
          return route.fulfill({ status: attempts === 1 ? 401 : 200, json: { code: 4013, message: '密码错误' } })
        }
        return route.fulfill({ json: { code: 200, data: {
          token: 'auth-feedback-test', expiresIn: 3600, user: { id: 'auth-feedback', username: 'test-user' },
        } } })
      }
      if (expireSession && path === '/api/mirror/sessions/today') {
        return route.fulfill({ status: 401, json: { code: 401, message: '请重新登录' } })
      }
      const data = path === '/api/mirror/sessions/today' ? { session: null }
        : path === '/api/settings' ? {} : []
      return route.fulfill({ json: { code: 200, data } })
    })

    const loginUrl = base + '/auth/login?redirect=%2Fchat'
    await page.goto(loginUrl)
    const user = page.getByLabel('用户名', { exact: true })
    const password = page.getByLabel('密码', { exact: true })
    const submit = page.getByRole('button', { name: '回到我的日常' })
    const rejected = page.getByRole('alert').filter({ hasText: '用户名或密码错误' })
    await user.fill('test-user')
    await password.evaluate(input => {
      window.credentialShakes = 0
      input.addEventListener('animationstart', event => {
        if (event.animationName.startsWith('auth-credential-shake')) window.credentialShakes += 1
      })
    })
    const documentStart = await page.evaluate(() => performance.timeOrigin)

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      await password.fill('incorrect-password')
      if (attempt === 1) await submit.click()
      else await password.press('Enter')
      await rejected.waitFor()
      assert.equal(attempts, attempt)
      assert.equal(page.url(), loginUrl, 'credential rejection preserves the requested destination')
      assert.equal(await page.evaluate(() => performance.timeOrigin), documentStart, 'login stays in the same document')
      assert.equal(await user.inputValue(), 'test-user')
      assert.equal(await password.inputValue(), '')
      assert.equal(await password.getAttribute('aria-invalid'), 'true')
      assert.equal(await password.evaluate(input => input === document.activeElement), true)

      if (reducedMotion === 'reduce') {
        assert.equal(await password.evaluate(input => getComputedStyle(input).animationName), 'none')
      } else {
        await page.waitForFunction(count => window.credentialShakes === count, attempt)
      }
    }

    await page.screenshot({ path: screenshots + '/wrong-password-' + width + '.png', animations: 'disabled' })
    await password.fill('working-password')
    await rejected.waitFor({ state: 'hidden' })
    await password.press('Enter')
    await page.waitForURL('**/chat')
    await page.getByRole('textbox', { name: '对话内容' }).waitFor()
    assert.equal(attempts, 3)
    assert.deepEqual(loginHeaders, [undefined, undefined, undefined])
    const expiry = await page.evaluate(() => Number(localStorage.getItem('mirror_token_expires')))
    assert.ok(expiry > Date.now() + 3_500_000 && expiry <= Date.now() + 3_600_000)

    expireSession = true
    await page.reload()
    await page.waitForURL('**/auth/login')
    await user.waitFor()
    assert.equal(await page.evaluate(() => localStorage.getItem('mirror_token')), null)
    assert.deepEqual(errors, [])
    await page.close()
    console.log('PASS ' + width + 'px: two inline rejections, retry, destination preserved and expired-session redirect')
  }
} finally {
  await browser.close()
}
