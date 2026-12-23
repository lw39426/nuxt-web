<script setup lang="ts">
import { computed, onBeforeUnmount, onDeactivated, shallowRef } from 'vue';
import { usePdfImageRenderer } from '~/composables/usePdfImageRenderer';
import type { CropRequest } from '~/utils/pdf/size';
import PdfImagePreviewModal from './PdfImagePreviewModal.vue';

const { busy, images, progress, error, cancel, clearImages, render } = usePdfImageRenderer();
const previewIndex = shallowRef<number>();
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

const packing = shallowRef(false);
const dragDepth = shallowRef(0);
const fileSelectionDisabled = computed(() => busy.value || packing.value);
const isDraggingFile = computed(() => dragDepth.value > 0 && !fileSelectionDisabled.value);
function convert() {
  if (!file.value || fileSelectionDisabled.value) return;
  previewIndex.value = undefined;
  void render(file.value, { format: format.value, dpi: Number(resolution.value) });
}

function crop(request: CropRequest) {
  if (!file.value || fileSelectionDisabled.value) return;
  void render(file.value, request);
}
function clearFile() {
  if (fileSelectionDisabled.value) return;
  previewIndex.value = undefined;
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
  previewIndex.value = undefined;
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
  previewIndex.value = undefined;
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
            <button
              type="button"
              class="min-h-11 text-skin underline"
              @click="previewIndex = index"
            >
              查看原图 / 裁剪<span class="sr-only">（第 {{ index + 1 }} 页）</span>
            </button>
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
    <PdfImagePreviewModal
      v-if="previewIndex !== undefined && images[previewIndex]"
      :images="images"
      :initial-index="previewIndex"
      :busy="busy || packing"
      :progress="progress"
      :error="error"
      @close="previewIndex = undefined"
      @apply="crop"
      @cancel="cancel"
    />
  </section>
</template>
