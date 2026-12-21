<script setup lang="ts">
import { useMediaQuery, useMounted } from '@vueuse/core';
import { computed, shallowRef, useId } from 'vue';
import type {
  ProductActiveFilterTag,
  ProductCatalogFilters,
  ProductCategory,
  ProductFilterKey,
  ProductFilterOptionGroup
} from '~/types/product';

const props = defineProps<{
  categories: ProductCategory[];
  selectedCategoryId: number | null;
  filterGroups: ProductFilterOptionGroup[];
  selectedFilters: ProductCatalogFilters;
  activeTags: ProductActiveFilterTag[];
  activeFilterCount: number;
  resultCount: number;
  brandsLoading: boolean;
  brandsError: string;
}>();

const emit = defineEmits<{
  'select-category': [id: number | null];
  'toggle-filter': [key: ProductFilterKey, option: string];
  'clear-filters': [];
  'retry-brands': [];
}>();

const mounted = useMounted();
const isDesktop = useMediaQuery('(min-width: 768px)');
const filtersOpenOverride = shallowRef<boolean | null>(null);
const filtersOpen = computed(() => filtersOpenOverride.value ?? (mounted.value && isDesktop.value));
const filterToggleLabel = computed(() => (filtersOpen.value ? '收起筛选' : '展开筛选'));
const filterPanelId = useId();
const availableGroups = computed(() =>
  props.filterGroups.filter((group) => group.options.length || group.key === 'brand')
);
const selectedGroupKey = shallowRef<ProductFilterKey>();
const activeGroupIndex = computed(() =>
  Math.max(
    0,
    availableGroups.value.findIndex((group) => group.key === selectedGroupKey.value)
  )
);
const activeGroupKey = computed(() => availableGroups.value[activeGroupIndex.value]?.key);

/** 用方向键及 Home/End 切换筛选标签，并移动键盘焦点。 */
function onTabKeydown(event: KeyboardEvent) {
  const groups = availableGroups.value;
  const current = activeGroupIndex.value;

  let next: number;
  switch (event.key) {
    case 'ArrowLeft':
      next = (current + groups.length - 1) % groups.length;
      break;
    case 'ArrowRight':
      next = (current + 1) % groups.length;
      break;
    case 'Home':
      next = 0;
      break;
    case 'End':
      next = groups.length - 1;
      break;
    default:
      return;
  }

  const group = groups[next];
  if (!group) return;
  event.preventDefault();
  selectedGroupKey.value = group.key;
  document.getElementById(`${filterPanelId}-tab-${group.key}`)?.focus();
}

/** 以候选项实际值判定选中，品牌按 code 比较而非名称。 */
function isSelected(key: ProductFilterKey, option: string): boolean {
  return props.selectedFilters[key] === option;
}
</script>

<template>
  <div class="bg-canvas">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2">
      <ProductCategoryPager
        :categories="categories"
        :selected-category-id="selectedCategoryId"
        @select="emit('select-category', $event)"
      />
    </div>
  </div>

  <section
    v-if="availableGroups.length || activeFilterCount"
    aria-label="角色筛选"
    class="bg-canvas border-b border-line"
  >
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          <p class="text-sm text-fg-muted" role="status">
            当前显示
            <strong
              class="inline-block min-w-[2ch] text-center text-fg font-semibold tabular-nums"
              >{{ resultCount }}</strong
            >
            位角色
          </p>
          <span
            v-for="tag in activeTags"
            :key="`${tag.key}-${tag.value}`"
            class="filter-skin-chip inline-flex max-w-full items-center gap-1 rounded-full py-0.5 pl-2.5 pr-1 text-xs"
          >
            <span class="shrink-0">{{ tag.label }}</span>
            <span class="min-w-0 break-words font-medium">{{ tag.displayValue }}</span>
            <button
              type="button"
              class="filter-remove grid size-7 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-[var(--skin-accent)]"
              :aria-label="`移除${tag.label}筛选 ${tag.displayValue}`"
              @click="emit('toggle-filter', tag.key, tag.value)"
            >
              <span class="i-carbon-close size-4" aria-hidden="true" />
            </button>
          </span>
        </div>
        <div class="ml-auto flex min-h-11 flex-wrap items-center justify-end gap-1.5">
          <button
            v-if="activeFilterCount"
            type="button"
            class="min-h-11 shrink-0 rounded-lg px-2 text-sm text-fg-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-[var(--skin-accent)]"
            @click="emit('clear-filters')"
          >
            重置
          </button>
          <button
            v-if="availableGroups.length"
            type="button"
            class="relative grid size-9 shrink-0 place-items-center rounded-xl border border-line text-fg hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-[var(--skin-accent)]"
            :class="{ 'filter-skin-chip': filtersOpen }"
            :aria-label="
              activeFilterCount
                ? `${filterToggleLabel}，已选 ${activeFilterCount} 项`
                : filterToggleLabel
            "
            :title="filterToggleLabel"
            :aria-expanded="filtersOpen"
            :aria-controls="filterPanelId"
            @click="filtersOpenOverride = !filtersOpen"
          >
            <span
              class="size-4"
              :class="filtersOpen ? 'i-lucide-chevron-up' : 'i-lucide-sliders-horizontal'"
              aria-hidden="true"
            />
            <span
              v-if="activeFilterCount"
              class="filter-skin-chip absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full px-0.5 text-xs leading-none tabular-nums ring-2 ring-canvas"
              aria-hidden="true"
            >
              {{ activeFilterCount }}
            </span>
          </button>
        </div>
      </div>

      <div
        v-show="filtersOpen && availableGroups.length"
        :id="filterPanelId"
        class="filter-panel mt-1 flex flex-col gap-2 rounded-xl border border-line bg-surface p-2 md:flex-row md:items-start md:gap-3"
      >
        <div
          role="tablist"
          aria-label="筛选类别"
          class="flex w-fit max-w-full shrink-0 overflow-x-auto rounded-lg bg-surface-muted p-1"
          @keydown="onTabKeydown"
        >
          <div class="relative isolate flex shrink-0" :style="{ '--active-tab': activeGroupIndex }">
            <span
              aria-hidden="true"
              class="filter-skin-chip filter-tab-indicator pointer-events-none absolute inset-y-0 left-0 -z-10 rounded-lg shadow-sm"
            />
            <button
              v-for="group in availableGroups"
              :id="`${filterPanelId}-tab-${group.key}`"
              :key="group.key"
              type="button"
              role="tab"
              class="filter-tab inline-flex min-h-11 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md px-1 text-sm font-medium motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-[var(--skin-accent)] md:min-h-9"
              :class="
                activeGroupKey === group.key ? 'filter-tab-selected' : 'text-fg-muted hover:text-fg'
              "
              :aria-selected="activeGroupKey === group.key"
              :aria-controls="`${filterPanelId}-group-${group.key}`"
              :tabindex="activeGroupKey === group.key ? 0 : -1"
              @click="selectedGroupKey = group.key"
            >
              {{ group.label }}
              <span v-if="selectedFilters[group.key]" class="text-xs tabular-nums"> 1 </span>
            </button>
          </div>
        </div>
        <div
          v-for="group in availableGroups"
          v-show="activeGroupKey === group.key"
          :id="`${filterPanelId}-group-${group.key}`"
          :key="group.key"
          role="tabpanel"
          :aria-labelledby="`${filterPanelId}-tab-${group.key}`"
          :aria-busy="group.key === 'brand' && brandsLoading"
          class="filter-tab-panel min-w-0 flex-1 border-t border-line pt-2 md:border-l md:border-t-0 md:py-1 md:pl-3"
        >
          <template v-if="group.key === 'brand'">
            <p v-if="brandsLoading" role="status" class="py-2 text-sm text-fg-muted">
              正在加载品牌…
            </p>
            <div
              v-else-if="brandsError"
              role="alert"
              class="flex flex-wrap items-center gap-2 text-sm text-fg-muted"
            >
              <p>{{ brandsError }}</p>
              <button
                type="button"
                class="min-h-11 rounded-lg px-3 text-sm font-medium text-fg hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-[var(--skin-accent)]"
                @click="emit('retry-brands')"
              >
                重试品牌
              </button>
            </div>
            <p v-else-if="!group.options.length" class="py-2 text-sm text-fg-muted">暂无启用品牌</p>
          </template>
          <div class="flex flex-wrap gap-x-2 gap-y-1">
            <button
              v-for="option in group.options"
              :key="option.value"
              type="button"
              class="filter-option min-h-11 max-w-full break-words rounded-full px-3 py-1 text-sm font-medium motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-[var(--skin-accent)] md:min-h-9"
              :class="
                isSelected(group.key, option.value)
                  ? 'filter-skin-chip'
                  : 'bg-transparent text-fg-muted'
              "
              :aria-pressed="isSelected(group.key, option.value)"
              @click="emit('toggle-filter', group.key, option.value)"
            >
              {{ option.label }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.filter-option {
  -webkit-tap-highlight-color: transparent;
}

.filter-skin-chip {
  background-color: var(--skin-chip-bg);
  color: var(--skin-ink-strong);
}

.filter-tab-selected {
  color: var(--skin-ink-strong);
}

.filter-remove:hover {
  background-color: var(--skin-chip-hover);
}

.filter-panel {
  --filter-tab-width: 4.25rem;
  /* 控制选中底色滑动速度 */
  --filter-tab-slide-duration: 240ms;
  /* 控制内容面板显示速度 */
  --filter-tab-content-duration: 180ms;
}

.filter-tab,
.filter-tab-indicator {
  width: var(--filter-tab-width);
}

.filter-tab-indicator {
  transform: translateX(calc(var(--active-tab) * 100%));
}

@media (prefers-reduced-motion: no-preference) {
  .filter-tab-indicator {
    transition: transform var(--filter-tab-slide-duration) cubic-bezier(0.22, 1, 0.36, 1);
  }

  .filter-tab-panel {
    animation: filter-tab-enter var(--filter-tab-content-duration) ease-out both;
  }
}

@keyframes filter-tab-enter {
  from {
    opacity: 0;
    transform: translateY(4px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
