<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { useEventListener } from '@vueuse/core';
import {
  centeredCrop,
  fitRatio,
  fullPage,
  sameCrop,
  type Crop,
  type CropRequest,
  type PdfImage,
  type Size
} from '~/utils/pdf/size';
import PdfImageViewport from './PdfImageViewport.vue';

const props = defineProps<{
  images: PdfImage[];
  initialIndex: number;
  busy: boolean;
  progress: string;
  error: string;
}>();
const emit = defineEmits<{ close: []; apply: [request: CropRequest]; cancel: [] }>();
const index = shallowRef(props.initialIndex);
const image = computed(() => props.images[index.value]!);
const all = shallowRef(false);
const ratio = shallowRef<number>();
const ratios = [
  { label: '自由', value: undefined },
  { label: '1:1', value: 1 },
  { label: '4:3', value: 4 / 3 },
  { label: '16:9', value: 16 / 9 },
  { label: '9:16', value: 9 / 16 }
];
const draft = shallowRef<Crop>(image.value);
const invalidInput = shallowRef<{ key: keyof Size; value: string }>();
const invalid = computed(() =>
  invalidInput.value
    ? `请输入正整数，选区不能超过原图 ${image.value.original.width} × ${image.value.original.height} px。`
    : ''
);
const submitted = shallowRef(false);
const editing = computed(() => submitted.value && props.busy);
const changed = computed(() => !sameCrop(image.value, draft.value));
const canApply = computed(() => !invalid.value && !props.busy && (changed.value || all.value));
const canDownload = computed(() => !invalid.value && !props.busy && !changed.value && !all.value);

function resetDraft() {
  const { x, y, width, height } = image.value;
  draft.value = { x, y, width, height };
  invalidInput.value = undefined;
  all.value = false;
}
watch(
  index,
  () => {
    submitted.value = false;
    ratio.value = undefined;
    resetDraft();
  },
  { immediate: true }
);
watch([() => props.busy, submitted], ([busy, applied]) => {
  if (!busy && applied && !props.error) {
    resetDraft();
    if (!props.progress) submitted.value = false;
  }
});

function updateCrop(crop: Crop) {
  if (props.busy) return;
  invalidInput.value = undefined;
  submitted.value = false;
  draft.value = crop;
}
function update(key: keyof Size, input: HTMLInputElement) {
  const value = input.valueAsNumber;
  const page = image.value.original;
  const size: Size = { width: draft.value.width, height: draft.value.height, [key]: value };
  if (ratio.value) {
    if (key === 'width') size.height = Math.max(1, Math.round(value / ratio.value));
    else size.width = Math.max(1, Math.round(value * ratio.value));
  }
  if (
    !Number.isInteger(value) ||
    value < 1 ||
    size.width > page.width ||
    size.height > page.height
  ) {
    invalidInput.value = { key, value: input.value };
    return;
  }
  updateCrop(centeredCrop(page, draft.value, size));
}
function selectRatio(value?: number) {
  ratio.value = value;
  const page = image.value.original;
  updateCrop(value ? centeredCrop(page, draft.value, fitRatio(page, value)) : { ...draft.value });
}
function toggleLock() {
  ratio.value = ratio.value ? undefined : draft.value.width / draft.value.height;
}
function restoreOriginal() {
  ratio.value = undefined;
  updateCrop(fullPage(image.value.original));
}
function apply() {
  if (!canApply.value) return;
  submitted.value = true;
  emit('apply', { index: index.value, all: all.value, crop: draft.value, ratio: ratio.value });
}

function navigate(delta: number) {
  const next = index.value + delta;
  if (!editing.value && props.images[next]) index.value = next;
}

function handleKey(event: KeyboardEvent) {
  if (event.target instanceof HTMLInputElement || event.altKey || event.ctrlKey || event.metaKey)
    return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    navigate(event.key === 'ArrowLeft' ? -1 : 1);
  }
}
useEventListener('keydown', handleKey);
</script>

<template>
  <UModal
    :open="true"
    fullscreen
    title="预览与裁剪"
    :dismissible="!editing"
    :ui="{ content: 'pdf-preview-dialog', overlay: 'z-[100]' }"
    @update:open="(open: boolean) => !open && emit('close')"
  >
    <template #content>
      <div class="flex shrink-0 items-center justify-between gap-1 px-3 py-1 text-fg">
        <h2 class="font-semibold">预览与裁剪</h2>
        <div class="flex items-center gap-1">
          <UButton
            icon="i-lucide-chevron-left"
            aria-label="上一页"
            color="neutral"
            variant="ghost"
            class="size-11 justify-center"
            :disabled="editing || index === 0"
            @click="navigate(-1)"
          />
          <span class="text-sm tabular-nums" aria-live="polite"
            >{{ index + 1 }} / {{ images.length }}</span
          >
          <UButton
            icon="i-lucide-chevron-right"
            aria-label="下一页"
            color="neutral"
            variant="ghost"
            class="size-11 justify-center"
            :disabled="editing || index === images.length - 1"
            @click="navigate(1)"
          />
        </div>
        <UButton
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          aria-label="关闭预览"
          class="size-11 justify-center"
          :disabled="editing"
          @click="emit('close')"
        />
      </div>
      <div class="preview-layout text-sm text-fg">
        <PdfImageViewport
          :url="image.original.url"
          :width="image.original.width"
          :height="image.original.height"
          :crop="draft"
          :ratio="ratio"
          :busy="busy"
          :page="index + 1"
          @change="updateCrop"
        />
        <form
          class="settings overflow-auto overscroll-contain border-line p-4"
          @submit.prevent="apply"
        >
          <div class="flex items-center justify-between gap-2">
            <h3 class="font-semibold">裁剪区域 (px)</h3>
            <button
              type="button"
              class="min-h-11 text-skin"
              :disabled="busy"
              @click="restoreOriginal"
            >
              恢复整页
            </button>
          </div>
          <div class="mb-3 flex rounded-lg bg-skin-soft p-1">
            <button
              v-for="item in ratios"
              :key="item.label"
              type="button"
              :disabled="busy"
              class="min-h-9 flex-1 rounded-md text-sm"
              :class="{ 'bg-surface text-skin font-semibold shadow-sm': item.value === ratio }"
              :aria-pressed="item.value === ratio"
              @click="selectRatio(item.value)"
            >
              {{ item.label }}
            </button>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <label
              v-for="key in ['width', 'height'] as const"
              :key="key"
              class="flex min-w-0 items-center gap-2"
            >
              {{ key === 'width' ? '宽' : '高' }}
              <input
                type="number"
                inputmode="numeric"
                required
                min="1"
                :max="image.original[key]"
                step="1"
                class="min-h-11 w-full min-w-0 rounded-lg border border-line bg-surface px-2 text-base"
                :disabled="busy"
                :value="invalidInput?.key === key ? invalidInput.value : draft[key]"
                @input="update(key, $event.target as HTMLInputElement)"
              />
            </label>
          </div>
          <div class="flex flex-wrap justify-between gap-x-2">
            <label class="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                class="size-4"
                :checked="!!ratio"
                :disabled="busy"
                @change="toggleLock"
              />锁定比例
            </label>
            <label v-if="images.length > 1" class="flex min-h-11 items-center gap-2">
              <input
                v-model="all"
                class="size-4"
                type="checkbox"
                :disabled="busy"
                @change="submitted = false"
              />应用到全部页
            </label>
          </div>
          <div class="space-y-1 text-xs leading-5 text-fg-muted">
            <p class="tabular-nums">
              原图 {{ image.original.width }} × {{ image.original.height }} · 左 {{ draft.x }}，上
              {{ draft.y }} px
            </p>
            <p v-if="all">
              按相对位置裁剪全部页面{{ ratio ? '，在各页选区内居中保留比例' : '' }}。
            </p>
            <p v-else-if="sameCrop(draft, fullPage(image.original))">
              在原图上拖出选区，或拖动边角裁剪。
            </p>
            <p v-else>拖动边角调整，框内移动，框外重画。</p>
          </div>
          <p v-if="invalid || (submitted && error)" role="alert" class="mt-2 text-red-500">
            {{ invalid || error }}
          </p>
          <p v-else-if="busy || submitted" role="status" class="mt-2 text-skin">{{ progress }}</p>
          <div class="mt-4 flex gap-2">
            <UButton
              type="submit"
              class="min-h-11 flex-1 justify-center"
              :disabled="!canApply"
              :loading="editing"
              >{{ all ? '裁剪全部页' : '应用裁剪' }}</UButton
            >
            <UButton
              v-if="editing"
              type="button"
              variant="soft"
              color="neutral"
              class="min-h-11"
              @click="emit('cancel')"
              >取消裁剪</UButton
            >
            <a
              v-else
              class="flex min-h-11 flex-1 items-center justify-center rounded-lg bg-skin-soft text-skin aria-disabled:opacity-50"
              :aria-disabled="!canDownload"
              :href="canDownload ? image.url : undefined"
              :download="image.name"
              >下载本页</a
            >
          </div>
        </form>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
:global(.pdf-preview-dialog) {
  position: fixed;
  z-index: 101;
  inset: 0;
  margin: auto;
  width: 100%;
  height: 100dvh;
  padding-top: env(safe-area-inset-top);
  padding-bottom: env(safe-area-inset-bottom);
  overflow: hidden;
}
.preview-layout {
  display: grid;
  flex: 1;
  min-height: 0;
  grid-template-rows: minmax(0, 1fr) auto;
}
.settings {
  border-top-width: 1px;
  max-height: 48dvh;
}
@media (min-width: 768px), (orientation: landscape) and (min-width: 600px) {
  .preview-layout {
    grid-template-columns: minmax(0, 1fr) 20rem;
    grid-template-rows: minmax(0, 1fr);
  }
  .settings {
    border-top-width: 0;
    border-left-width: 1px;
    max-height: none;
  }
}
@media (min-width: 900px) and (min-height: 600px) {
  :global(.pdf-preview-dialog) {
    width: min(94vw, 80rem);
    height: 90dvh;
    border-radius: 1rem;
  }
}
</style>
