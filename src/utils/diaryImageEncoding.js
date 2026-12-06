const MAIN_LIMIT = 2 * 1024 * 1024
const THUMB_LIMIT = 128 * 1024

export function fitDiaryImage(width, height, limit) {
  const ratio = Math.min(1, limit / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) }
}

async function decodeImage(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { image: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() }
    } catch {
      // Some WebView decoder formats are only available through HTMLImageElement.
    }
  }
  const image = new Image()
  const url = URL.createObjectURL(file)
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve
      image.onerror = () => reject(new Error('这张图片无法读取'))
      image.src = url
    })
    return { image, width: image.naturalWidth, height: image.naturalHeight, release: () => URL.revokeObjectURL(url) }
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }
}

function drawImage(image, width, height, limit) {
  const canvas = document.createElement('canvas')
  Object.assign(canvas, fitDiaryImage(width, height, limit))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前设备无法压缩图片')
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return { canvas, context }
}

function encode(canvas, type, quality) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob)
    else reject(new Error('当前设备无法导出图片'))
  }, type, quality))
}

function inspectImage(source, width, height, png) {
  const { canvas, context } = drawImage(source, width, height, 96)
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
  if (!png) return { screenshot: false, transparent: data.some((channel, index) => index % 4 === 3 && channel < 255) }
  let flat = 0
  let contrasted = 0
  let transparent = false
  for (let i = 0; i < data.length; i += 4) {
    transparent ||= data[i + 3] < 255
    if (i < 4) continue
    const difference = Math.abs(data[i] - data[i - 4]) + Math.abs(data[i + 1] - data[i - 3]) + Math.abs(data[i + 2] - data[i - 2])
    if (difference < 12) flat++
    if (difference >= 240) contrasted++
  }
  const pixels = data.length / 4
  return { transparent, screenshot: flat / pixels > .58 && contrasted / pixels > .02 }
}

export async function prepareDiaryImage(file) {
  if (!file || !/^image\/(?:jpeg|jpg|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.type)) {
    throw new Error('请选择照片或截图')
  }
  const { image, width, height, release } = await decodeImage(file)
  try {
    const { canvas } = drawImage(image, width, height, 2048)
    const { canvas: thumbCanvas } = drawImage(image, width, height, 400)
    const { screenshot, transparent } = inspectImage(image, width, height, file.type === 'image/png')
    let main = await encode(canvas, 'image/webp', screenshot ? .9 : .82)
    if (main.size > MAIN_LIMIT) main = await encode(canvas, 'image/webp', .7)
    if ((screenshot || transparent) && main.type === 'image/webp') {
      const png = await encode(canvas, 'image/png')
      if (png.size < main.size) main = png
    }
    if (main.size > MAIN_LIMIT) throw new Error('压缩后的图片仍超过 2 MB，请换一张图')
    let thumbnail = await encode(thumbCanvas, 'image/webp', .8)
    if (thumbnail.size > THUMB_LIMIT) thumbnail = await encode(thumbCanvas, 'image/webp', .6)
    if (thumbnail.type !== 'image/webp' || thumbnail.size > THUMB_LIMIT) {
      throw new Error('当前设备无法生成日记图片缩略图')
    }
    const base = file.name.replace(/\.[^.]+$/, '') || '日记图片'
    return {
      file: new File([main], base + (main.type === 'image/png' ? '.png' : '.webp'), { type: main.type }),
      thumbnail: new File([thumbnail], 'thumbnail.webp', { type: 'image/webp' }),
    }
  } finally {
    release()
  }
}

