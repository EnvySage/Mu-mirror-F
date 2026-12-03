import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const host = process.env.MIRROR_UI_URL || 'http://127.0.0.1:5198'
const output = process.env.MIRROR_MEMORY_SCREENSHOTS || '.verify/personal-statements'
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' })
    const errors = []
    const confirmed = []
    const manualTerms = []
    const longMeaning = '这是小蓝的新释义。它指的是那辆骑了很久的蓝色通勤自行车。'.repeat(5)
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(() => {
      localStorage.setItem('mirror_token', 'memory-fixture')
      localStorage.setItem('mirror_user', JSON.stringify({ id: 'memory-fixture', username: '合成记忆账号' }))
    })
    const proposals = [
      { id: 'accept-fixture', version: 1, state: 'PENDING', payload: { description: longMeaning, sourceRecordId: 81 }, preview: { term: '小蓝', currentDescription: '以前指旧雨伞' } },
      { id: 'dismiss-fixture', version: 1, state: 'PENDING', payload: { description: '不接受的猜测', sourceRecordId: 82 }, preview: { term: '旧工作', currentDescription: '现行释义' } },
    ]
    await page.route(url => url.pathname.startsWith('/api/'), async route => {
      const path = new URL(route.request().url()).pathname
      let data = []
      if (path === '/api/glossary' && route.request().method() === 'POST') {
        const draft = route.request().postDataJSON()
        assert.deepEqual(draft, { term: '夜班车', aliases: ['末班车'], description: '回家的最后一班公交' })
        data = { id: 88, ...draft, status: 'confirmed' }
        manualTerms.push(data)
      } else if (path === '/api/glossary') data = {
        pending: [],
        confirmed: [
          { id: 11, term: '小蓝', description: '以前指旧雨伞', status: 'confirmed' },
          ...manualTerms,
          ...Array.from({ length: 24 }, (_, index) => ({
            id: 100 + index, term: '测试词 ' + index, description: '这是为了验证长列表的词条', status: 'confirmed',
          })),
        ],
        dismissed: [{ id: 12, term: '晚风', description: '以前的通勤路线', status: 'dismissed' }],
      }
      else if (path === '/api/settings') data = {}
      else if (path === '/api/glossary/revisions') data = proposals.filter(item => item.state === 'PENDING')
      else if (path === '/api/records/81') data = { id: 81, content: '小蓝现在指我的自行车。', status: 'record_only' }
      else if (path === '/api/assistant/actions/accept-fixture/confirm') {
        assert.equal(route.request().postDataJSON().expectedVersion, 1)
        confirmed.push(path)
        data = { state: 'SUCCEEDED' }
        proposals[0].state = data.state
      } else if (path === '/api/assistant/actions/dismiss-fixture/cancel') {
        assert.equal(route.request().postDataJSON().expectedVersion, 1)
        confirmed.push(path)
        data = { state: 'CANCELLED' }
        proposals[1].state = data.state
      }
      await route.fulfill({ json: { code: 200, data } })
    })
    await page.goto(host + '/settings')
    const dictionary = page.locator('#settings-glossary')
    const board = dictionary.getByRole('region', { name: '词条卡片' })
    const tile = (word, group) => board.getByRole('button').filter({ hasText: group })
      .filter({ has: page.getByText(word, { exact: true }) })
    await tile('小蓝', '词义修订').waitFor()
    await page.locator('.settings-index a[href="#settings-glossary"]').click()
    await page.screenshot({ path: output + '/settings-' + width + '.png' })

    const boardSize = await board.evaluate(node => ({
      height: node.clientHeight, content: node.scrollHeight, overflowsSideways: node.scrollWidth > node.clientWidth,
    }))
    assert.ok(boardSize.height <= 336 && boardSize.content > boardSize.height)
    assert.equal(boardSize.overflowsSideways, false)
    await dictionary.getByRole('button', { name: /^待确认/ }).first().click()
    await board.getByText('这里还没有词条。').waitFor()
    await dictionary.getByRole('button', { name: /^已生效/ }).first().click()
    assert.equal(await board.getByRole('button').count(), 25)
    const liveTerm = tile('小蓝', '已生效')
    await liveTerm.click()
    const liveDetail = page.getByRole('dialog', { name: '小蓝', exact: true })
    await liveDetail.getByRole('button', { name: '停用', exact: true }).waitFor()
    await page.keyboard.press('Escape')
    await liveDetail.waitFor({ state: 'hidden' })
    assert.equal(await liveTerm.evaluate(node => document.activeElement === node), true)

    await dictionary.getByRole('button', { name: /^已忽略/ }).first().click()
    await tile('晚风', '已忽略').click()
    const archived = page.getByRole('dialog', { name: '晚风', exact: true })
    await archived.getByRole('button', { name: '恢复', exact: true }).waitFor()
    await archived.getByRole('button', { name: '关闭详情' }).click()
    await archived.waitFor({ state: 'hidden' })
    await dictionary.getByRole('button', { name: /手动加词/ }).click()
    const add = page.getByRole('dialog', { name: '手动加词' })
    await add.getByLabel('释义').waitFor()
    await add.getByRole('button', { name: '取消', exact: true }).click()
    await add.waitFor({ state: 'hidden' })

    await dictionary.getByRole('button', { name: /^词义修订/ }).first().click()
    await tile('小蓝', '词义修订').click()
    const revision = page.getByRole('dialog', { name: '小蓝', exact: true })
    await revision.getByText(longMeaning, { exact: true }).waitFor()
    await revision.getByText('以前指旧雨伞', { exact: true }).waitFor()
    assert.equal(confirmed.length, 0)
    await page.screenshot({ path: output + '/detail-' + width + '.png' })
    const geometry = await revision.locator('.revision-meaning').evaluateAll(boxes => boxes.map(box => {
      const rect = box.getBoundingClientRect()
      return { top: rect.top, left: rect.left, right: rect.right }
    }))
    if (width === 390) assert.ok(geometry[1].top > geometry[0].top)
    else assert.ok(geometry[1].left > geometry[0].right && geometry[1].top === geometry[0].top)
    await revision.getByRole('button', { name: '查看来源日记' }).click()
    await revision.waitFor({ state: 'hidden' })
    const diary = page.getByRole('dialog', { name: '记录详情' })
    await diary.getByText('小蓝现在指我的自行车。', { exact: true }).waitFor()
    await diary.getByRole('button', { name: '返回', exact: true }).click()
    await diary.waitFor({ state: 'hidden' })
    await tile('小蓝', '词义修订').click()
    await revision.getByRole('button', { name: '采用新释义' }).click()
    await revision.waitFor({ state: 'hidden' })
    await tile('小蓝', '词义修订').waitFor({ state: 'detached' })
    await tile('旧工作', '词义修订').click()
    const otherDetail = page.getByRole('dialog', { name: '旧工作', exact: true })
    await otherDetail.getByRole('button', { name: '忽略建议' }).click()
    await otherDetail.waitFor({ state: 'hidden' })
    await board.getByText('这里还没有词条。').waitFor()
    assert.equal(confirmed.length, 2)
    await dictionary.getByRole('button', { name: /手动加词/ }).click()
    await add.getByLabel('词条', { exact: true }).fill('夜班车')
    await add.getByLabel('别名（选填）').fill('末班车')
    await add.getByLabel('释义', { exact: true }).fill('回家的最后一班公交')
    await add.getByRole('button', { name: '加入词典' }).click()
    await add.waitFor({ state: 'hidden' })
    await tile('夜班车', '已生效').click()
    const addedDetail = page.getByRole('dialog', { name: '夜班车', exact: true })
    await addedDetail.getByText('末班车', { exact: true }).waitFor()
    await addedDetail.getByRole('button', { name: '关闭详情' }).click()
    await addedDetail.waitFor({ state: 'hidden' })
    assert.equal(await dictionary.getByRole('button', { name: /聊天记忆/ }).count(), 0)
    await page.getByRole('button', { name: '管理聊天记忆', exact: true }).click()
    await page.getByRole('dialog', { name: '聊天记忆管理' }).waitFor()
    assert.deepEqual(errors, [])
    await page.close()
    console.log('personal statement revision browser flow passed at width', width)
  }
} finally {
  await browser.close()
}
