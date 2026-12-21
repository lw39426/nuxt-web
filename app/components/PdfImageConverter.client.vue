<script setup lang="ts">
import type { PDFDocumentLoadingTask } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

const file = shallowRef<File>();
const formatOptions = [
  { label: 'PNG（无损）', value: 'png' },
  { label: 'JPG（更小体积）', value: 'jpg' }
];
const resolutionOptions = [
  { label: '标准 · 144 DPI', value: '144' },
  { label: '清晰 · 216 DPI', value: '216' },
  { label: '高清 · 300 DPI', value: '300' }
];
const format = shallowRef('png');
const resolution = shallowRef('300');
const busy = shallowRef(false);
const packing = shallowRef(false);
const dragDepth = shallowRef(0);
const fileSelectionDisabled = computed(() => busy.value || packing.value);
const isDraggingFile = computed(() => dragDepth.value > 0 && !fileSelectionDisabled.value);
const progress = shallowRef('');
const error = shallowRef('');
const images = shallowRef<
  { url: string; blob: Blob; name: string; width: number; height: number }[]
>([]);
let task: PDFDocumentLoadingTask | undefined;
let generation = 0;

function clearImages() {
  images.value.forEach((image) => URL.revokeObjectURL(image.url));
  images.value = [];
}
function cancel() {
  generation++;
  void task?.destroy();
  task = undefined;
  busy.value = false;
  progress.value = '';
}
function clearFile() {
  if (fileSelectionDisabled.value) return;
  cancel();
  clearImages();
  file.value = undefined;
  error.value = '';
}
function selectFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = input.files;
  if (files) acceptFiles(files);
  input.value = '';
}
function acceptFiles(files: FileList) {
  if (fileSelectionDisabled.value || !files.length) return;
  if (files.length > 1) {
    error.value = '每次只能选择一个 PDF 文件。';
    return;
  }
  const selected = files.item(0);
  if (!selected) return;
  if (!/\.pdf$/i.test(selected.name) || !selected.size || selected.size > 50 * 1024 * 1024) {
    error.value = '请选择大小不超过 50MB 的 PDF 文件。';
    return;
  }
  cancel();
  clearImages();
  error.value = '';
  file.value = selected;
}
function enterDropZone(event: DragEvent) {
  if (event.dataTransfer?.types.includes('Files')) dragDepth.value++;
}
function leaveDropZone() {
  dragDepth.value = Math.max(0, dragDepth.value - 1);
}
function dragOverDropZone(event: DragEvent) {
  const transfer = event.dataTransfer;
  if (transfer) {
    transfer.dropEffect =
      !fileSelectionDisabled.value && transfer.types.includes('Files') ? 'copy' : 'none';
  }
}
function dropFiles(event: DragEvent) {
  dragDepth.value = 0;
  if (event.dataTransfer) acceptFiles(event.dataTransfer.files);
}
async function convert() {
  if (!file.value || busy.value || packing.value) return;
  clearImages();
  error.value = '';
  busy.value = true;
  const current = ++generation;
  const outputFormat = format.value;
  // PDF 的标准坐标单位是 1/72 英寸，按目标采样分辨率计算像素尺寸。
  const scale = Number(resolution.value) / 72;
  let loading: PDFDocumentLoadingTask | undefined;
  try {
    progress.value = '正在读取 PDF…';
    const pdfjs = await import('pdfjs-dist');
    const data = await file.value.arrayBuffer();
    if (current !== generation) return;
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    loading = pdfjs.getDocument({ data, isEvalSupported: false });
    task = loading;
    const pdf = await loading.promise;
    if (pdf.numPages > 50) throw new Error('最多支持 50 页，请拆分 PDF 后再转换。');
    const baseName = file.value.name.replace(/\.pdf$/i, '');
    let outputBytes = 0;
    for (let index = 1; index <= pdf.numPages; index++) {
      if (current !== generation) return;
      progress.value = `正在转换第 ${index} / ${pdf.numPages} 页`;
      const page = await pdf.getPage(index);
      const viewport = page.getViewport({ scale });
      const width = Math.ceil(viewport.width);
      const height = Math.ceil(viewport.height);
      // A3 在 300 DPI 下约 1740 万像素，保留高清输出并限制单页画布内存。
      if (width > 8192 || height > 8192 || width * height > 18_000_000) {
        throw new Error(
          `第 ${index} 页为 ${width} × ${height} 像素，超出单边 8192 像素或单页 1800 万像素限制。请调整页面尺寸或清晰度后重试。`
        );
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('浏览器无法创建图片画布。');
      await page.render({ canvas, canvasContext: context, viewport, background: '#ffffff' })
        .promise;
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => (result ? resolve(result) : reject(new Error('图片生成失败'))),
          `image/${outputFormat === 'jpg' ? 'jpeg' : 'png'}`,
          0.96
        );
      });
      canvas.width = canvas.height = 0;
      page.cleanup();
      if (current !== generation) return;
      outputBytes += blob.size;
      if (outputBytes > 120 * 1024 * 1024) {
        throw new Error('导出图片合计超过 120MB，请降低清晰度或拆分 PDF 后重试。');
      }
      images.value = [
        ...images.value,
        {
          blob,
          width,
          height,
          url: URL.createObjectURL(blob),
          name: `${baseName}-${String(index).padStart(3, '0')}.${outputFormat}`
        }
      ];
    }
    progress.value = `转换完成，共 ${images.value.length} 张图片`;
  } catch (cause) {
    if (current !== generation) return;
    clearImages();
    progress.value = '';
    const name = (cause as Error).name;
    error.value =
      name === 'PasswordException'
        ? '该 PDF 需要密码，请先解锁后重试。'
        : name === 'InvalidPDFException'
          ? 'PDF 文件损坏或格式无效，请更换文件。'
          : (cause as Error).message || '转换失败，请更换文件后重试。';
  } finally {
    await loading?.destroy();
    if (current === generation) {
      busy.value = false;
      task = undefined;
    }
  }
}
async function downloadZip() {
  if (busy.value || packing.value || !images.value.length) return;
  packing.value = true;
  error.value = '';
  try {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    images.value.forEach((image) => zip.file(image.name, image.blob));
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${file.value?.name.replace(/\.pdf$/i, '') || 'PDF'}-图片.zip`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch {
    error.value = '打包失败，请逐页下载图片。';
  } finally {
    packing.value = false;
  }
}
function dispose() {
  dragDepth.value = 0;
  cancel();
  clearImages();
}
onBeforeUnmount(dispose);
onDeactivated(dispose);
</script>

<template>
  <section class="space-y-5" aria-label="PDF 图片转换器">
    <div class="space-y-5 rounded-2xl border border-line bg-surface p-4 sm:p-6">
      <label
        class="block rounded-xl border border-dashed bg-skin-soft p-6 text-center focus-within:ring-2 focus-within:ring-skin"
        :class="[
          isDraggingFile ? 'border-skin ring-2 ring-skin' : 'border-line',
          fileSelectionDisabled ? 'cursor-not-allowed' : 'cursor-pointer'
        ]"
        @dragenter.prevent="enterDropZone"
        @dragover.prevent="dragOverDropZone"
        @dragleave="leaveDropZone"
        @drop.prevent="dropFiles"
      >
        <span class="i-lucide-file-image mx-auto mb-3 block size-7 text-skin" aria-hidden="true" />
        <span class="block text-sm font-medium text-fg">{{
          isDraggingFile ? '松开以选择 PDF' : file?.name || '点击选择 PDF 文件'
        }}</span>
        <span class="mt-2 block text-xs text-fg-muted">也可将 PDF 拖到此处 · 最多 50MB、50 页</span>
        <input
          type="file"
          accept=".pdf,application/pdf"
          class="sr-only"
          :disabled="fileSelectionDisabled"
          @change="selectFile"
        />
      </label>
      <div v-if="file" class="flex justify-end">
        <UButton
          type="button"
          color="neutral"
          variant="ghost"
          icon="i-lucide-trash-2"
          class="min-h-11"
          :disabled="fileSelectionDisabled"
          @click="clearFile"
        >
          清除文件
        </UButton>
      </div>
      <div class="flex flex-wrap items-end gap-4">
        <div class="flex min-w-44 flex-1 flex-col gap-2 text-sm text-fg">
          <label for="pdf-image-format">图片格式</label>
          <BaseSelect
            id="pdf-image-format"
            v-model="format"
            :options="formatOptions"
            placeholder="图片格式"
            :disabled="fileSelectionDisabled"
          />
        </div>
        <div class="flex min-w-44 flex-1 flex-col gap-2 text-sm text-fg">
          <label for="pdf-image-resolution">清晰度</label>
          <BaseSelect
            id="pdf-image-resolution"
            v-model="resolution"
            :options="resolutionOptions"
            placeholder="清晰度"
            :disabled="fileSelectionDisabled"
          />
        </div>
        <UButton class="min-h-11" :disabled="!file || packing" :loading="busy" @click="convert"
          >开始转换</UButton
        >
        <UButton v-if="busy" color="neutral" variant="soft" @click="cancel">取消转换</UButton>
      </div>
      <p class="text-xs text-fg-muted">文字和线条建议导出 PNG。扫描件的细节取决于原始扫描质量。</p>
      <p v-if="progress" role="status" class="text-sm text-fg-muted">{{ progress }}</p>
      <p v-if="error" role="alert" class="text-sm text-red-500">{{ error }}</p>
    </div>
    <div v-if="images.length" class="space-y-4">
      <div class="flex items-center justify-between gap-3">
        <h2 class="text-base font-semibold text-fg">图片预览</h2>
        <UButton :disabled="busy" :loading="packing" @click="downloadZip">打包下载 ZIP</UButton>
      </div>
      <div class="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <div
          v-for="(image, index) in images"
          :key="image.url"
          class="min-w-0 rounded-xl border border-line bg-surface p-3"
        >
          <img
            :src="image.url"
            :alt="`第 ${index + 1} 页预览`"
            class="h-48 w-full object-contain"
            loading="lazy"
          />
          <div
            class="mt-2 flex flex-wrap items-center justify-between gap-x-2 text-xs text-fg-muted"
          >
            <span>{{ image.width }} × {{ image.height }} px</span>
            <a :href="image.url" target="_blank" rel="noopener" class="py-2 text-skin underline">
              查看原图<span class="sr-only">（第 {{ index + 1 }} 页，在新标签页打开）</span>
            </a>
          </div>
          <a
            :href="image.url"
            :download="image.name"
            class="mt-3 flex min-h-11 items-center justify-center rounded-lg bg-skin-soft text-sm font-medium text-skin"
            >下载第 {{ index + 1 }} 页</a
          >
        </div>
      </div>
    </div>
  </section>
</template>
