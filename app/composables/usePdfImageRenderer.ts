import type { PDFDocumentProxy, PDFDocumentLoadingTask } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { shallowRef } from 'vue'
import {
  cropPlan,
  sizeError,
  type PdfImage,
  type CropRequest,
  type Crop,
  fullPage,
  sameCrop
} from '~/utils/pdf/size'

type Conversion = { format: string; dpi: number }

async function renderPage(
  pdf: PDFDocumentProxy,
  number: number,
  mime: string,
  dpi: number,
  crop?: Crop
) {
  const page = await pdf.getPage(number)
  const canvas = document.createElement('canvas')
  try {
    const viewport = page.getViewport({ scale: dpi / 72 })
    const { width, height, x, y } = crop ?? {
      x: 0,
      y: 0,
      width: Math.ceil(viewport.width),
      height: Math.ceil(viewport.height)
    }
    const message = sizeError({ width, height })
    if (message)
      throw new Error(
        `第 ${number} 页（${width} × ${height}）：${message} 请降低清晰度或调整尺寸。`
      )
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('浏览器无法创建图片画布。')
    // 裁剪坐标基于旋转后的原图像素，只平移视口，画布边界截取选区。
    const transform = crop ? [1, 0, 0, 1, -x, -y] : undefined
    await page.render({
      canvas,
      canvasContext: context,
      viewport,
      transform,
      background: '#ffffff'
    }).promise
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error('图片生成失败'))),
        mime,
        0.96
      )
    })
    return { blob, width, height, x, y }
  } finally {
    canvas.width = canvas.height = 0
    page.cleanup()
  }
}

function releaseCrop(image: PdfImage) {
  if (image.url !== image.original.url) URL.revokeObjectURL(image.url)
}

export function usePdfImageRenderer() {
  const images = shallowRef<PdfImage[]>([])
  const busy = shallowRef(false)
  const progress = shallowRef('')
  const error = shallowRef('')
  let task: PDFDocumentLoadingTask | undefined
  let generation = 0

  function clearImages() {
    images.value.forEach((image) => {
      releaseCrop(image)
      URL.revokeObjectURL(image.original.url)
    })
    images.value = []
  }

  function cancel() {
    generation++
    void task?.destroy()
    task = undefined
    busy.value = false
    progress.value = ''
  }

  async function render(file: File, options: Conversion | CropRequest) {
    if (busy.value) return
    const initial = 'dpi' in options
    if (initial) clearImages()
    error.value = ''
    busy.value = true
    const current = ++generation
    let loading: PDFDocumentLoadingTask | undefined
    const pending = new Map<number, PdfImage>()
    try {
      const plan = initial ? undefined : cropPlan(images.value, options)
      if (plan?.size === 0) {
        progress.value = '裁剪区域未变化'
        return
      }
      progress.value = '正在读取 PDF…'
      const pdfjs = await import('pdfjs-dist')
      const data = await file.arrayBuffer()
      if (current !== generation) return
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
      loading = pdfjs.getDocument({ data })
      task = loading
      const pdf = await loading.promise
      if (pdf.numPages > 50) throw new Error('最多支持 50 页，请拆分 PDF 后再转换。')
      const baseName = file.name.replace(/\.pdf$/i, '')
      const indices = plan ? [...plan.keys()] : Array.from({ length: pdf.numPages }, (_, i) => i)
      let bytes = images.value.reduce(
        (sum, image, i) => sum + (plan?.has(i) ? 0 : image.blob.size),
        0
      )
      for (const [step, index] of indices.entries()) {
        if (current !== generation) return
        progress.value = initial
          ? `正在转换第 ${step + 1} / ${indices.length} 页`
          : `正在裁剪（${step + 1}/${indices.length}）`
        const old = images.value[index]
        const crop = plan?.get(index)
        let image: PdfImage
        if (old && crop && sameCrop(crop, fullPage(old.original))) {
          image = { ...old, ...crop, blob: old.original.blob, url: old.original.url }
        } else {
          const dpi = initial ? options.dpi : old!.original.dpi
          const mime = initial
            ? options.format === 'jpg'
              ? 'image/jpeg'
              : 'image/png'
            : old!.original.blob.type
          const result = await renderPage(pdf, index + 1, mime, dpi, crop)
          if (current !== generation) return
          const url = URL.createObjectURL(result.blob)
          image = {
            ...result,
            url,
            original: old?.original ?? {
              width: result.width,
              height: result.height,
              dpi,
              url,
              blob: result.blob
            },
            name: initial
              ? `${baseName}-${String(index + 1).padStart(3, '0')}.${options.format}`
              : old!.name
          }
        }
        if (initial) images.value = [...images.value, image]
        else pending.set(index, image)
        bytes += image.blob.size
        if (bytes > 120 * 1024 * 1024)
          throw new Error('导出图片合计超过 120MB，请缩小裁剪范围后重试。')
      }
      // 编辑全部成功后再替换，取消或失败时保留原有下载结果。
      if (!initial) {
        const previous = images.value
        images.value = previous.map((image, i) => pending.get(i) ?? image)
        pending.forEach((_, i) => releaseCrop(previous[i]!))
        pending.clear()
      }
      progress.value = initial
        ? `转换完成，共 ${images.value.length} 张图片`
        : `已更新 ${indices.length} 张图片`
    } catch (cause) {
      if (current !== generation) return
      if (initial) clearImages()
      progress.value = ''
      const { name, message } = cause as Error
      error.value =
        name === 'PasswordException'
          ? '该 PDF 需要密码，请先解锁后重试。'
          : name === 'InvalidPDFException'
            ? 'PDF 文件损坏或格式无效，请更换文件。'
            : message || '转换失败，请更换文件后重试。'
    } finally {
      pending.forEach(releaseCrop)
      if (current === generation) {
        task = undefined
        busy.value = false
        await loading?.destroy()
      }
    }
  }

  return { images, busy, progress, error, render, cancel, clearImages }
}
