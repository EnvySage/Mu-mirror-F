const IMAGE_ID = /^[1-9][0-9]{0,18}$/
const MAX_ID = '9223372036854775807'
const VAULT_IMAGE = /^!\[([^\]\\\r\n]{0,120})\]\(vault:([1-9][0-9]{0,18})\)/
const LINK = /^(!?)\[([^\]\r\n]+)\]\(([^\s()<>"']+)\)/
const INLINE = /[![_*\x60\\]/g

export const DIARY_IMAGE_LIMIT = 6

export function validDiaryImageId(id) {
  return typeof id === 'string' && IMAGE_ID.test(id) && (id.length < MAX_ID.length || id <= MAX_ID)
}

export function formatDiaryImage(id, name) {
  if (!validDiaryImageId(id)) throw new Error('图片编号无效')
  const alt = String(name || '日记图片').replace(/[\]\\\s]+/gu, ' ').trim().slice(0, 120)
  return '!' + '[' + alt + '](vault:' + id + ')'
}

export function safeDiaryLink(href) {
  if (!/^https?:\/\//i.test(href) || /[\s\\\u0000-\u001f\u007f]/u.test(href)) return ''
  try {
    const url = new URL(href)
    return url.hostname ? href : ''
  } catch {
    return ''
  }
}

function appendText(result, text) {
  if (!text) return
  const previous = result.at(-1)
  if (previous?.type === 'text') previous.text += text
  else result.push({ type: 'text', text })
}

function inline(line, offset = 0, depth = 0, captureImagesOnly = false) {
  // Links and emphasis can start before an attachment. Keep their syntax from swallowing a live token.
  const attachments = !captureImagesOnly && line.includes('](vault:')
    ? inline(line, offset, depth, true).filter(node => node.type === 'image')
    : []
  const nodes = []
  let cursor = 0
  const nextMarker = new RegExp(INLINE)
  while (cursor < line.length) {
    nextMarker.lastIndex = cursor
    const marker = nextMarker.exec(line)
    if (!marker) {
      appendText(nodes, line.slice(cursor))
      break
    }
    appendText(nodes, line.slice(cursor, marker.index))
    cursor = marker.index
    const tail = line.slice(cursor)
    let consumed = 1
    const first = tail[0]
    if (first === '\\' && /^\\[!-\/:-@[-\x60{-~]/.test(tail)) {
      appendText(nodes, tail[1])
      consumed = 2
    } else if (first.charCodeAt(0) === 96) {
      const open = tail.match(/^\x60+/)[0]
      let close = tail.indexOf(open, open.length)
      while (close !== -1 && (tail[close - 1]?.charCodeAt(0) === 96 || tail[close + open.length]?.charCodeAt(0) === 96)) {
        close = tail.indexOf(open, close + open.length)
      }
      consumed = close === -1 ? open.length : close + open.length
      if (close === -1) appendText(nodes, open)
      else nodes.push({ type: 'code', text: tail.slice(open.length, close) })
    } else if (first === '!' || first === '[') {
      const image = first === '!' && tail.match(VAULT_IMAGE)
      const link = !captureImagesOnly && !image && tail.match(LINK)
      if (image && validDiaryImageId(image[2])) {
        consumed = image[0].length
        nodes.push({ type: 'image', text: image[1], id: image[2], start: offset + cursor, end: offset + cursor + consumed })
      } else if (link && !attachments.some(asset => asset.start >= offset + cursor && asset.start < offset + cursor + link[0].length)) {
        consumed = link[0].length
        const href = safeDiaryLink(link[3])
        if (href) nodes.push({ type: 'link', href, text: link[2] })
        else appendText(nodes, link[0])
      } else {
        appendText(nodes, first)
      }
    } else {
      const emphasis = !captureImagesOnly && depth < 6 && tail.match(/^(\*\*|__|\*|_)(?=\S)(.+?)(?<=\S)\1/u)
      const inWord = first === '_' && /[\p{L}\p{N}]/u.test(line[cursor - 1] || '')
      const emphasisEnd = emphasis && offset + cursor + emphasis[0].length - emphasis[1].length
      if (emphasis && !inWord && !attachments.some(asset => asset.start >= offset + cursor && asset.start < emphasisEnd && asset.end > emphasisEnd)) {
        consumed = emphasis[0].length
        nodes.push({ type: emphasis[1].length === 2 ? 'strong' : 'em', tokens: inline(emphasis[2], offset + cursor + emphasis[1].length, depth + 1) })
      } else {
        appendText(nodes, first)
      }
    }
    cursor += consumed
  }
  return nodes
}

function sourceLines(source) {
  return Array.from(String(source ?? '').matchAll(/([^\r\n]*)(?:\r\n|\r|\n|$)/g), match => ({
    text: match[1], start: match.index,
  })).filter((line, index, lines) => index < lines.length - 1 || line.text !== '')
}

export function diaryMarkdown(source) {
  const blocks = []
  let group = null
  let fence = null
  const addLine = (type, tokens) => {
    if (group?.type !== type) {
      group = { type, lines: [] }
      blocks.push(group)
    }
    group.lines.push(tokens)
  }
  for (const { text, start } of sourceLines(source)) {
    const marker = text.match(/^ {0,3}(\x60{3,}|~{3,})(.*)$/)
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) {
        fence = null
        group = null
      } else {
        addLine('pre', [{ type: 'text', text }])
      }
    } else if (marker) {
      fence = marker[1]
      group = null
    } else if (text.trim()) {
      const heading = text.match(/^ {0,3}(#{1,6})[ \t]+/)
      const quote = text.match(/^\s*>[ \t]?/)
      const unordered = text.match(/^\s*[-*+]\s+/)
      const ordered = text.match(/^\s*\d+[.)]\s+/)
      const prefix = heading || quote || unordered || ordered
      const width = prefix?.[0].length || 0
      if (heading) group = null
      addLine(heading ? 'h' + heading[1].length : quote ? 'blockquote' : unordered ? 'ul' : ordered ? 'ol' : 'p', inline(text.slice(width), start + width))
      if (heading) group = null
    } else {
      group = null
    }
  }
  return blocks
}

function imagesIn(tokens) {
  return tokens.flatMap(token => token.type === 'image' ? [token] : token.tokens ? imagesIn(token.tokens) : [])
}

export function diaryImageTokens(source) {
  return diaryMarkdown(source).flatMap(block => block.lines.flatMap(imagesIn))
}

export function withoutDiaryImages(source) {
  const text = String(source ?? '')
  let start = 0
  const parts = diaryImageTokens(text).map(image => {
    const prefix = text.slice(start, image.start)
    start = image.end
    return prefix
  })
  return parts.join('') + text.slice(start)
}

export function diaryDisplayText(source) {
  const text = String(source ?? '')
  let cursor = 0
  let result = ''
  diaryImageTokens(text).forEach((image, index) => {
    result += text.slice(cursor, image.start) + '[图片' + (index + 1) + ']'
    cursor = image.end
  })
  return result + text.slice(cursor)
}

export function diaryContentFromDisplay(display, images) {
  const text = String(display ?? '')
  if (!images.length) return { raw: text, removed: [] }
  const pattern = /\[图片(\d+)\]/g
  const used = new Set()
  let cursor = 0
  let result = ''
  let match
  while ((match = pattern.exec(text))) {
    const number = Number(match[1])
    const image = images[number - 1]
    if (!image || used.has(number)) throw new Error('图片编号无效，请重新插入图片')
    used.add(number)
    result += text.slice(cursor, match.index) + formatDiaryImage(image.id, image.text)
    cursor = pattern.lastIndex
  }
  result += text.slice(cursor)
  return {
    raw: result,
    removed: images.filter((_image, index) => !used.has(index + 1)).map(image => image.id),
  }
}

function inlineText(tokens) {
  return tokens.map(token => token.type === 'image' ? '' : token.tokens ? inlineText(token.tokens) : token.text).join('')
}

export function diaryMarkdownText(source) {
  return diaryMarkdown(source).flatMap(block => block.lines.map(inlineText)).filter(line => line.trim()).join('\n')
}

export function diaryImageIssue(source) {
  const images = diaryImageTokens(source)
  if (images.length > DIARY_IMAGE_LIMIT) return '一篇日记最多添加 6 张图片'
  if (new Set(images.map(image => image.id)).size !== images.length) return '同一张图片只能添加一次'
  return ''
}
