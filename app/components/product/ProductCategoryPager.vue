<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core';
import type { ProductCategory } from '~/types/product';

const props = defineProps<{ categories: ProductCategory[]; selectedCategoryId: number | null }>();
const emit = defineEmits<{ select: [id: number | null] }>();

const entries = computed(() => [{ id: null, name: '全部', image: '' }, ...props.categories]);
const track = useTemplateRef<HTMLDivElement>('track');

function revealSelectedCategory() {
  const element = track.value;
  if (!element || element.scrollWidth <= element.clientWidth) return;
  const selected = element.querySelector('[aria-pressed="true"]');
  if (!selected) return;
  const viewport = element.getBoundingClientRect();
  const button = selected.getBoundingClientRect();
  const shift =
    button.left < viewport.left
      ? button.left - viewport.left
      : Math.max(0, button.right - viewport.right);
  element.scrollLeft += shift;
}

watch(() => props.selectedCategoryId, revealSelectedCategory, { flush: 'post' });
useResizeObserver(track, revealSelectedCategory);
</script>

<template>
  <div ref="track" class="category-track" role="group" aria-label="按作品分类筛选">
    <button
      v-for="entry in entries"
      :key="entry.id ?? 'all'"
      type="button"
      class="category-entry"
      :aria-pressed="entry.id === selectedCategoryId"
      @click="emit('select', entry.id)"
    >
      <span class="category-art" aria-hidden="true">
        <UiImage
          v-if="entry.image"
          :src="entry.image"
          alt=""
          loading="lazy"
          class="h-full w-full object-contain"
        >
          <template #fallback><span class="i-lucide-layers size-4" /></template>
        </UiImage>
        <span
          v-else
          :class="entry.id === null ? 'i-carbon-grid' : 'i-lucide-layers'"
          class="size-4"
        />
      </span>
      <span class="category-name">{{ entry.name }}</span>
    </button>
  </div>
</template>

<style scoped>
.category-track {
  display: flex;
  gap: 0.375rem;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
}

.category-track::-webkit-scrollbar {
  display: none;
}

.category-entry {
  display: inline-flex;
  min-height: 2.75rem;
  min-width: 0;
  flex: none;
  align-items: center;
  gap: 0.5rem;
  padding: 0.375rem 0.625rem;
  border-radius: 0.625rem;
  color: var(--fg-muted);
  cursor: pointer;
}

.category-entry:focus-visible {
  outline: 2px solid var(--skin-accent);
  outline-offset: -2px;
}

.category-entry:hover {
  background: var(--surface-muted);
  color: var(--fg);
}

.category-entry[aria-pressed='true'] {
  background: var(--skin-chip-bg);
  color: var(--skin-ink-strong);
  font-weight: 600;
}

.category-art {
  display: grid;
  width: 1.75rem;
  height: 1.75rem;
  flex: none;
  place-items: center;
  overflow: hidden;
  border-radius: 0.375rem;
  background: var(--surface-muted);
}

.category-name {
  max-width: 10rem;
  overflow: hidden;
  font-size: 0.875rem;
  line-height: 1.25rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (min-width: 768px) {
  .category-track {
    flex-wrap: wrap;
  }
}
</style>
