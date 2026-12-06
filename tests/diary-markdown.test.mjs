import test from 'node:test'
import assert from 'node:assert/strict'
import { diaryContentFromDisplay, diaryDisplayText, diaryImageTokens, diaryMarkdown, diaryMarkdownText, formatDiaryImage, safeDiaryLink } from '../src/utils/diaryMarkdown.js'
import { fitDiaryImage } from '../src/utils/diaryImageEncoding.js'

test('only live vault tokens attach and their original positions survive Windows newlines', () => {
  const source = '首行\r\n![晚霞](vault:42) `![示例](vault:43)`\r\n\\![字面](vault:44)\r\n```\r\n![围栏](vault:45)\r\n```\r\n![极限](vault:9223372036854775807) ![溢出](vault:9223372036854775808)'
  const images = diaryImageTokens(source)
  assert.deepEqual(images.map(({ id }) => id), ['42', '9223372036854775807'])
  assert.equal(source.slice(images[0].start, images[0].end), '![晚霞](vault:42)')
  assert.equal(formatDiaryImage('42', '试]验\\图片\n标题'), '![试 验 图片 标题](vault:42)')
})

test('external images downgrade to a link and markup stays text in the AST', () => {
  const [paragraph] = diaryMarkdown('<b>文字</b> ![图](https://example.com/image.png) [危险](javascript:alert) ![私图](vault:42)')
  const tokens = paragraph.lines[0]
  assert.equal(tokens[0].text, '<b>文字</b> ')
  assert.deepEqual(tokens.find(token => token.type === 'link'), { type: 'link', href: 'https://example.com/image.png', text: '图' })
  assert.deepEqual(tokens.filter(token => token.type === 'image').map(({ id, text }) => ({ id, text })), [{ id: '42', text: '私图' }])
  for (const unsafe of ['javascript:alert', 'data:image/png;base64,AA', '//example.com', 'https:\\example.com', 'https://ex ample.com']) assert.equal(safeDiaryLink(unsafe), '')
})

test('text previews omit attachments while preserving formatted prose and line boundaries', () => {
  assert.equal(diaryMarkdownText('# **旧日记**\n\n- ![私图](vault:42)\n- *下一行*'), '旧日记\n下一行')
  assert.deepEqual(diaryMarkdown('# 标题\n\n> 引用\n\n- 一\n- 二\n\n`代码`').map(({ type }) => type), ['h1', 'blockquote', 'ul', 'p'])
})

test('picture resizing retains aspect ratio and never enlarges small images', () => {
  assert.deepEqual(fitDiaryImage(8000, 4000, 2048), { width: 2048, height: 1024 })
  assert.deepEqual(fitDiaryImage(3, 600, 400), { width: 2, height: 400 })
  assert.deepEqual(fitDiaryImage(12, 16, 400), { width: 12, height: 16 })
})


test('live image tokens take priority inside unsupported syntax and HTML stays escaped', () => {
  const source = '[![照片](vault:42)](https://example.com) **![图**注](vault:43) <b title="![HTML 中的图](vault:44)">'
  assert.deepEqual(diaryImageTokens(source).map(image => image.id), ['42', '43', '44'])
})

test('editor shows friendly image labels and converts them back to vault tokens', () => {
  const source = '第一张\n![晚霞](vault:42)\n第二张\n![猫](vault:43)'
  const display = diaryDisplayText(source)
  assert.equal(display, '第一张\n[图片1]\n第二张\n[图片2]')
  const images = diaryImageTokens(source)
  assert.deepEqual(diaryContentFromDisplay(display, images), { raw: source, removed: [] })
  assert.deepEqual(diaryContentFromDisplay('只留文字', images), { raw: '只留文字', removed: ['42', '43'] })
  assert.throws(() => diaryContentFromDisplay('[图片2] [图片2]', images), /图片编号无效/)
  assert.throws(() => diaryContentFromDisplay('[图片9]', images), /图片编号无效/)
})

