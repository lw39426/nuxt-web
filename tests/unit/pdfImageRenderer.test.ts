import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePdfImageRenderer } from '~/composables/usePdfImageRenderer'
import type { CropRequest } from '~/utils/pdf/size'

const render = vi.hoisted(() => vi.fn(() => ({ promise: Promise.resolve() })))
vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({
    destroy: vi.fn(),
    promise: Promise.resolve({
      numPages: 2,
      getPage: async () => ({
        getViewport: () => ({ width: 100, height: 200 }),
        render,
        cleanup: vi.fn()
      })
    })
  })
}))

const request: CropRequest = {
  index: 0,
  crop: { x: 10, y: 20, width: 70, height: 130 },
  all: true
}
const file = new File(['pdf'], 'test.pdf')
async function setup() {
  vi.stubGlobal('document', {
    createElement: () => ({
      getContext: () => ({}),
      toBlob: (callback: (blob: Blob) => void, type: string) =>
        callback(new Blob(['image'], { type }))
    })
  })
  const renderer = usePdfImageRenderer()
  await renderer.render(file, { format: 'jpg', dpi: 144 })
  expect(renderer.images.value).toHaveLength(2)
  const revoke = vi.spyOn(URL, 'revokeObjectURL')
  return { renderer, revoke, original: renderer.images.value }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('PDF 重新渲染', () => {
  it('单页平移截取框内像素，保留原图、格式和其他页面', async () => {
    const { renderer, revoke, original } = await setup()
    await renderer.render(file, { ...request, all: false })
    expect(render).toHaveBeenLastCalledWith(
      expect.objectContaining({ transform: [1, 0, 0, 1, -10, -20] })
    )
    expect(renderer.images.value[0]).toMatchObject({
      ...request.crop,
      original: { width: 100, height: 200 },
      name: 'test-001.jpg'
    })
    expect(renderer.images.value[0]!.blob.type).toBe('image/jpeg')
    expect(renderer.images.value[1]).toBe(original[1])
    expect(revoke).not.toHaveBeenCalled()
    const cropped = renderer.images.value[0]!
    await renderer.render(file, {
      ...request,
      all: false,
      crop: { x: 0, y: 0, width: 100, height: 200 }
    })
    expect(renderer.images.value[0]!.url).toBe(original[0]!.url)
    expect(revoke).toHaveBeenCalledWith(cropped.url)
    renderer.clearImages()
  })

  it.each(['失败', '取消'])('批量修改中途%s时只释放暂存的图片', async (scenario) => {
    const { renderer, revoke, original } = await setup()
    render
      .mockImplementationOnce(() => ({ promise: Promise.resolve() }))
      .mockImplementationOnce(() => {
        if (scenario === '失败') throw new Error('渲染失败')
        renderer.cancel()
        return { promise: Promise.resolve() }
      })
    await renderer.render(file, request)
    expect(renderer.images.value).toBe(original)
    expect(renderer.error.value).toBe(scenario === '失败' ? '渲染失败' : '')
    expect(renderer.busy.value).toBe(false)
    expect(revoke).toHaveBeenCalledTimes(1)
    for (const image of original) expect(revoke).not.toHaveBeenCalledWith(image.url)
    renderer.clearImages()
  })
})
