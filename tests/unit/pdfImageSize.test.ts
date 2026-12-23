import { describe, expect, it } from 'vitest'
import { cropPlan, dragCrop, fullPage, sizeError, type PdfImage } from '~/utils/pdf/size'

const page = { width: 1000, height: 1500 }
const images: PdfImage[] = [page, { width: 1500, height: 1000 }].map((size, index) => {
  const file = { url: 'blob:' + index, blob: new Blob() }
  return {
    ...fullPage(size),
    ...file,
    original: { ...file, ...size, dpi: 300 },
    name: String(index)
  }
})
const crop = { x: 100, y: 300, width: 400, height: 600 }
const request = { index: 0, all: true, crop }

describe('PDF 图片裁剪', () => {
  it('移动保持尺寸，边界不超出原图', () => {
    expect(dragCrop(page, crop, 'move', -150, 2000)).toEqual({ ...crop, x: 0, y: 900 })
  })
  it('拖动角点时固定对角，不能翻转选框', () => {
    expect(dragCrop(page, crop, 'nw', -200, 50)).toEqual({ x: 0, y: 350, width: 500, height: 550 })
    expect(dragCrop(page, crop, 'se', -500, -700)).toEqual({ ...crop, width: 1, height: 1 })
  })
  it('锁定比例时角点和边均保持比例', () => {
    expect(dragCrop(page, crop, 'nw', 100, 20, 2 / 3)).toEqual({
      x: 200,
      y: 450,
      width: 300,
      height: 450
    })
    expect(dragCrop(page, crop, 'e', 200, 0, 2 / 3)).toEqual({
      x: 100,
      y: 150,
      width: 600,
      height: 900
    })
  })
  it('横竖混排按相对区域批量映射，锁定时居中内接', () => {
    expect(cropPlan(images, request).get(1)).toEqual({ x: 150, y: 200, width: 600, height: 400 })
    expect(cropPlan(images, { ...request, ratio: 2 / 3 }).get(1)).toEqual({
      x: 317,
      y: 200,
      width: 267,
      height: 400
    })
    expect(cropPlan(images, { ...request, all: false }).size).toBe(1)
  })
  it('等尺寸移动也要重新裁剪，恢复整页时跳过未改动页', () => {
    const edited = images.map((image, i) => (i ? image : { ...image, ...crop, x: 50 }))
    expect(cropPlan(edited, request).get(0)).toEqual(crop)
    expect([...cropPlan(edited, { ...request, crop: fullPage(page) })]).toEqual([
      [0, fullPage(page)]
    ])
  })
  it('拒绝超出原图、像素或画布限制的区域', () => {
    for (const invalid of [{ x: -1 }, { x: 601 }, { y: 901 }, { width: 0 }, { height: 1.5 }]) {
      expect(() => cropPlan(images, { ...request, crop: { ...crop, ...invalid } })).toThrow(
        '原图范围'
      )
    }
    expect(sizeError({ width: 6000, height: 3000 })).toBe('')
    expect(sizeError({ width: 6000, height: 3001 })).toBeTruthy()
    expect(sizeError({ width: 8193, height: 1 })).toBeTruthy()
  })
})
