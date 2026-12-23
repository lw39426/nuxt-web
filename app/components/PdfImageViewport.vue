<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue';
import { useElementSize } from '@vueuse/core';
import PdfCropOverlay from './PdfCropOverlay.vue';
import type { Size, Crop } from '~/utils/pdf/size';

const props = defineProps<
  Size & { url: string; page: number; crop: Crop; ratio?: number; busy: boolean }
>();
const emit = defineEmits<{ change: [crop: Crop] }>();
const pan = shallowRef(false);
const viewport = useTemplateRef<HTMLDivElement>('viewport');
const { width, height } = useElementSize(viewport, undefined, { box: 'border-box' });
const zoom = shallowRef<number>();
const fit = computed(() =>
  Math.min(
    Math.max(0, width.value - 40) / props.width,
    Math.max(0, height.value - 40) / props.height,
    1
  )
);
const scale = computed(() => zoom.value ?? fit.value);
const imageStyle = computed(() => ({
  width: props.width * scale.value + 'px',
  height: props.height * scale.value + 'px'
}));

watch([() => props.url, width], () => {
  zoom.value = undefined;
  pan.value = false;
});
watch(
  () => props.crop,
  () => {
    pan.value = false;
  }
);

async function setZoom(value?: number, event?: WheelEvent) {
  const el = viewport.value;
  if (!el || !scale.value) return;
  const bounds = el.getBoundingClientRect();
  const x = event ? event.clientX - bounds.left : el.clientWidth / 2;
  const y = event ? event.clientY - bounds.top : el.clientHeight / 2;
  const left =
    (el.scrollLeft + x - Math.max(20, (el.clientWidth - props.width * scale.value) / 2)) /
    scale.value;
  const top =
    (el.scrollTop + y - Math.max(20, (el.clientHeight - props.height * scale.value) / 2)) /
    scale.value;
  zoom.value = value === undefined ? undefined : Math.min(4, Math.max(fit.value, value));
  await nextTick();
  el.scrollLeft = left * scale.value - x + 20;
  el.scrollTop = top * scale.value - y + 20;
}

let drag: { x: number; y: number } | undefined;
function startDrag(event: PointerEvent) {
  const el = viewport.value;
  if (event.defaultPrevented || !el || event.pointerType !== 'mouse' || event.button !== 0) return;
  el.setPointerCapture(event.pointerId);
  drag = { x: el.scrollLeft + event.clientX, y: el.scrollTop + event.clientY };
}
function move(event: PointerEvent) {
  const el = viewport.value;
  if (!drag || !el) return;
  el.scrollLeft = drag.x - event.clientX;
  el.scrollTop = drag.y - event.clientY;
}
</script>

<template>
  <div class="flex min-h-0 min-w-0 flex-col">
    <div
      ref="viewport"
      class="flex min-h-0 flex-1 overflow-auto overscroll-contain bg-[#28292e]"
      :class="{ 'cursor-grab active:cursor-grabbing': scale > fit }"
      @wheel.prevent="setZoom(scale * ($event.deltaY < 0 ? 1.2 : 1 / 1.2), $event)"
      @pointerdown="startDrag"
      @pointermove="move"
      @lostpointercapture="drag = undefined"
    >
      <div class="m-auto shrink-0 p-5">
        <div class="relative" :style="imageStyle">
          <img
            :src="url"
            :alt="`第 ${page} 页原图`"
            draggable="false"
            class="block size-full select-none shadow-md"
          />
          <PdfCropOverlay
            v-if="!pan"
            :class="{ 'pointer-events-none': busy }"
            :page="{ width: props.width, height: props.height }"
            :crop="crop"
            :ratio="ratio"
            @change="emit('change', $event)"
          />
        </div>
      </div>
    </div>
    <div class="flex shrink-0 items-center justify-center gap-0 py-1 text-sm">
      <UButton
        color="neutral"
        :variant="pan ? 'soft' : 'ghost'"
        :aria-pressed="pan"
        aria-label="平移查看原图"
        title="平移查看原图"
        icon="i-lucide-hand"
        class="size-11 justify-center"
        @click="pan = !pan"
      />
      <UButton
        color="neutral"
        variant="ghost"
        icon="i-lucide-minus"
        aria-label="缩小"
        class="size-11 justify-center"
        :disabled="scale <= fit"
        @click="setZoom(scale / 1.25)"
      />
      <span class="w-12 text-center tabular-nums">{{ Math.round(scale * 100) }}%</span>
      <UButton
        color="neutral"
        variant="ghost"
        icon="i-lucide-plus"
        aria-label="放大"
        class="size-11 justify-center"
        :disabled="scale >= 4"
        @click="setZoom(scale * 1.25)"
      />
      <UButton color="neutral" variant="ghost" class="min-h-11" @click="setZoom()">适应</UButton>
      <UButton
        color="neutral"
        variant="ghost"
        class="min-h-11"
        aria-label="原始像素"
        @click="setZoom(1)"
        >原大</UButton
      >
    </div>
  </div>
</template>
