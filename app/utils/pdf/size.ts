export interface Size {
  width: number
  height: number
}
export interface Crop extends Size {
  x: number
  y: number
}
export interface PdfImage extends Crop {
  original: Size & { dpi: number; url: string; blob: Blob }
  url: string
  blob: Blob
  name: string
}
export interface CropRequest {
  index: number
  all: boolean
  crop: Crop
  ratio?: number
}
export type Handle = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se'

export function sizeError({ width, height }: Size) {
  if (![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 8192)) {
    return '宽高须为 1 至 8192 之间的整数。'
  }
  return width * height > 18_000_000 ? '单页不能超过 1800 万像素。' : ''
}

export function fullPage({ width, height }: Size): Crop {
  return { x: 0, y: 0, width, height }
}
export function sameCrop(a: Crop, b: Crop) {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}
const clamp = (value: number, max: number, min = 0) =>
  Math.max(min, Math.min(max, Math.round(value)))

export function placeCrop(page: Size, { x, y, width, height }: Crop): Crop {
  return { x: clamp(x, page.width - width), y: clamp(y, page.height - height), width, height }
}

export function centeredCrop(page: Size, box: Crop, { width, height }: Size) {
  return placeCrop(page, {
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
    width,
    height
  })
}

export function fitRatio(box: Size, ratio: number): Size {
  return {
    width: clamp(box.height * ratio, box.width, 1),
    height: clamp(box.width / ratio, box.height, 1)
  }
}

// 角点以对角为锚，单边以对边中点为锚。拖动距离始终相对按下时的原图像素计算。
export function dragCrop(
  page: Size,
  start: Crop,
  handle: Handle | 'move',
  dx: number,
  dy: number,
  ratio?: number
): Crop {
  if (handle === 'move') return placeCrop(page, { ...start, x: start.x + dx, y: start.y + dy })
  const sx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0
  const sy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0
  const right = start.x + start.width
  const bottom = start.y + start.height
  const maxWidth =
    sx < 0
      ? right
      : sx > 0
        ? page.width - start.x
        : start.width + 2 * Math.min(start.x, page.width - right)
  const maxHeight =
    sy < 0
      ? bottom
      : sy > 0
        ? page.height - start.y
        : start.height + 2 * Math.min(start.y, page.height - bottom)
  let width = clamp(start.width + sx * dx, maxWidth, 1)
  let height = clamp(start.height + sy * dy, maxHeight, 1)
  if (ratio) {
    const byWidth = sx && (!sy || Math.abs(dx) >= Math.abs(dy) * ratio)
    const limit = fitRatio({ width: maxWidth, height: maxHeight }, ratio)
    if (byWidth) {
      width = Math.min(width, limit.width)
      height = clamp(width / ratio, maxHeight, 1)
    } else {
      height = Math.min(height, limit.height)
      width = clamp(height * ratio, maxWidth, 1)
    }
  }
  return placeCrop(page, {
    x: start.x + ((start.width - width) * (1 - sx)) / 2,
    y: start.y + ((start.height - height) * (1 - sy)) / 2,
    width,
    height
  })
}

export function cropPlan(images: PdfImage[], request: CropRequest) {
  const changes = new Map<number, Crop>()
  const { index, all, crop, ratio } = request
  const source = images[index]!.original
  if (
    sizeError(crop) ||
    !Number.isInteger(crop.x) ||
    !Number.isInteger(crop.y) ||
    crop.x < 0 ||
    crop.y < 0 ||
    crop.x + crop.width > source.width ||
    crop.y + crop.height > source.height
  ) {
    throw new Error('裁剪区域须在原图范围内。')
  }
  images.forEach((image, i) => {
    if (!all && index !== i) return
    const page = image.original
    let target = crop
    if (page.width !== source.width || page.height !== source.height) {
      const scaleX = page.width / source.width
      const scaleY = page.height / source.height
      const box = placeCrop(page, {
        x: crop.x * scaleX,
        y: crop.y * scaleY,
        width: Math.max(1, Math.round(crop.width * scaleX)),
        height: Math.max(1, Math.round(crop.height * scaleY))
      })
      target = ratio ? centeredCrop(page, box, fitRatio(box, ratio)) : box
    }
    if (!sameCrop(image, target)) changes.set(i, target)
  })
  return changes
}
