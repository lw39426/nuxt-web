<script setup lang="ts">
import { computed, useTemplateRef } from 'vue';
import { dragCrop, fullPage, sameCrop, type Crop, type Handle, type Size } from '~/utils/pdf/size';

const props = defineProps<{ page: Size; crop: Crop; ratio?: number }>();
const emit = defineEmits<{ change: [crop: Crop] }>();
const surface = useTemplateRef<HTMLDivElement>('surface');
const handles: Handle[] = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'];
const frame = computed(() => ({
  left: (props.crop.x / props.page.width) * 100 + '%',
  top: (props.crop.y / props.page.height) * 100 + '%',
  width: (props.crop.width / props.page.width) * 100 + '%',
  height: (props.crop.height / props.page.height) * 100 + '%'
}));
const mask = computed(() => {
  const { left, top, width, height } = frame.value;
  const right = `calc(${left} + ${width})`;
  const bottom = `calc(${top} + ${height})`;
  return {
    clipPath: `polygon(evenodd, 0 0,100% 0,100% 100%,0 100%,0 0,
    ${left} ${top},${right} ${top},${right} ${bottom},${left} ${bottom},${left} ${top})`
  };
});
let drag:
  | {
      id: number;
      x: number;
      y: number;
      start: Crop;
      handle: Handle | 'move' | 'draw';
      scaleX: number;
      scaleY: number;
    }
  | undefined;

function start(event: PointerEvent, handle: Handle | 'move' | 'draw') {
  const el = surface.value;
  if (!el || !event.isPrimary || event.button !== 0) return;
  const bounds = el.getBoundingClientRect();
  el.setPointerCapture(event.pointerId);
  if (handle === 'move' && sameCrop(props.crop, fullPage(props.page))) handle = 'draw';
  drag = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    start: props.crop,
    handle,
    scaleX: props.page.width / bounds.width,
    scaleY: props.page.height / bounds.height
  };
  if (handle === 'draw') {
    drag.start = {
      x: Math.min(
        props.page.width - 1,
        Math.max(0, Math.floor((event.clientX - bounds.left) * drag.scaleX))
      ),
      y: Math.min(
        props.page.height - 1,
        Math.max(0, Math.floor((event.clientY - bounds.top) * drag.scaleY))
      ),
      width: 1,
      height: 1
    };
  }
}
function move(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.id) return;
  const dx = event.clientX - drag.x,
    dy = event.clientY - drag.y;
  let handle = drag.handle;
  if (handle === 'draw') {
    if (Math.hypot(dx, dy) < 4) return;
    handle = dy < 0 ? (dx < 0 ? 'nw' : 'ne') : dx < 0 ? 'sw' : 'se';
  }
  emit(
    'change',
    dragCrop(props.page, drag.start, handle, dx * drag.scaleX, dy * drag.scaleY, props.ratio)
  );
}
function nudge(event: KeyboardEvent) {
  const step = event.shiftKey ? 10 : 1;
  const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
  const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
  if (!dx && !dy) return;
  event.stopPropagation();
  event.preventDefault();
  emit('change', dragCrop(props.page, props.crop, 'move', dx, dy));
}
</script>

<template>
  <div
    ref="surface"
    class="absolute inset-0 touch-none select-none cursor-crosshair"
    @pointerdown.prevent="start($event, 'draw')"
    @pointermove="move"
    @lostpointercapture="drag = undefined"
  >
    <div class="pointer-events-none absolute inset-0 bg-black/60" :style="mask" />
    <div
      class="crop-frame"
      :class="{ whole: sameCrop(crop, fullPage(page)) }"
      :style="frame"
      tabindex="0"
      role="group"
      aria-label="裁剪区，方向键移动，按住 Shift 每次移动 10 像素"
      @keydown="nudge"
      @pointerdown.stop.prevent="start($event, 'move')"
    >
      <span
        v-for="handle in handles"
        :key="handle"
        :data-edge="handle"
        class="grip"
        :style="{ cursor: handle + '-resize' }"
        @pointerdown.stop.prevent="start($event, handle)"
      />
    </div>
  </div>
</template>

<style scoped>
.crop-frame {
  position: absolute;
  cursor: move;
  outline: 1.5px solid #777bff;
  box-shadow: inset 0 0 0 1px #ffffffab;
  container-type: size;
}
.crop-frame:focus-visible {
  outline: 3px solid #777bff;
}
.crop-frame.whole {
  cursor: crosshair;
}
.crop-frame::before,
.crop-frame::after {
  content: '';
  position: absolute;
  pointer-events: none;
  border: 0 solid #ffffffbf;
  filter: drop-shadow(0 0 1px #0007);
}
.crop-frame::before {
  inset: 0 33.333%;
  border-inline-width: 1px;
}
.crop-frame::after {
  inset: 33.333% 0;
  border-block-width: 1px;
}
.grip {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 36px;
  height: 36px;
  transform: translate(-50%, -50%);
  display: grid;
  place-items: center;
}
.grip[data-edge*='w'] {
  left: 0;
}
.grip[data-edge*='e'] {
  left: 100%;
}
.grip[data-edge*='n'] {
  top: 0;
}
.grip[data-edge*='s'] {
  top: 100%;
}
.grip::after {
  content: '';
  width: 17px;
  height: 17px;
  border: 0 solid white;
  filter: drop-shadow(0 1px 2px #000a);
}
.grip[data-edge*='n']::after {
  border-top-width: 4px;
  align-self: start;
  margin-top: 16px;
}
.grip[data-edge*='s']::after {
  border-bottom-width: 4px;
  align-self: end;
  margin-bottom: 16px;
}
.grip[data-edge*='w']::after {
  border-left-width: 4px;
  justify-self: start;
  margin-left: 16px;
}
.grip[data-edge*='e']::after {
  border-right-width: 4px;
  justify-self: end;
  margin-right: 16px;
}
.grip:is([data-edge='n'], [data-edge='s']) {
  width: calc(100% - 36px);
}
.grip:is([data-edge='n'], [data-edge='s'])::after {
  width: 28px;
}
.grip:is([data-edge='e'], [data-edge='w']) {
  height: calc(100% - 36px);
}
.grip:is([data-edge='e'], [data-edge='w'])::after {
  height: 28px;
}
@container (width < 74px) or (height < 74px) {
  .grip:is([data-edge='n'], [data-edge='s'], [data-edge='e'], [data-edge='w']) {
    display: none;
  }
  .grip {
    scale: 0.65;
    transform-origin: 0 0;
  }
}
</style>
