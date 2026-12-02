<script setup lang="ts">
import type { TextDiffRow } from '~/utils/textDiff';

const props = defineProps<{
  result: { rows: TextDiffRow[]; added: number; removed: number };
}>();
const onlyChanges = defineModel<boolean>('onlyChanges', { required: true });
const hasChanges = computed(() => props.result.added > 0 || props.result.removed > 0);
const visibleRows = computed(() =>
  onlyChanges.value
    ? props.result.rows.filter((row) => row.kind !== 'unchanged')
    : props.result.rows
);
</script>

<template>
  <section class="overflow-hidden rounded-2xl border border-line bg-surface" aria-label="对比结果">
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 sm:px-6">
      <div>
        <h2 class="text-base font-semibold text-fg">对比结果</h2>
        <p class="mt-1 text-sm text-fg-muted" role="status">
          {{
            hasChanges ? `新增 ${result.added} 行 · 删除 ${result.removed} 行` : '两篇文本没有差异'
          }}
        </p>
      </div>
      <label
        v-if="hasChanges"
        class="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-fg"
      >
        <input v-model="onlyChanges" type="checkbox" class="size-4 accent-[var(--skin-accent)]" />
        仅看改动
      </label>
    </div>

    <div v-if="hasChanges" class="border-t border-line">
      <div class="diff-row bg-surfaceMuted py-2 text-xs font-medium text-fg-muted">
        <span class="text-center">原文</span>
        <span class="text-center">修改稿</span>
        <span class="col-span-2">内容</span>
      </div>
      <ol role="list" class="list-none divide-y divide-line">
        <li
          v-for="row in visibleRows"
          :key="row.oldLine ? `old-${row.oldLine}` : `new-${row.newLine}`"
          class="diff-row text-sm text-fg"
          :class="row.kind === 'unchanged' ? undefined : `diff-row--${row.kind}`"
        >
          <span class="select-none text-center text-xs leading-6 tabular-nums text-fg-muted">{{
            row.oldLine
          }}</span>
          <span class="select-none text-center text-xs leading-6 tabular-nums text-fg-muted">{{
            row.newLine
          }}</span>
          <span class="select-none text-center font-mono leading-6" aria-hidden="true">{{
            row.kind === 'added' ? '+' : row.kind === 'removed' ? '−' : ''
          }}</span>
          <div class="diff-text min-w-0 py-1 pr-3 leading-6">
            <span v-if="row.kind !== 'unchanged'" class="sr-only">{{
              row.kind === 'added' ? '新增：' : '删除：'
            }}</span>
            <template v-if="row.segments?.length">
              <span
                v-for="(segment, index) in row.segments"
                :key="index"
                :class="{ 'diff-highlight': segment.changed }"
                v-text="segment.text"
              />
            </template>
            <span v-else v-text="row.text" />
          </div>
        </li>
      </ol>
    </div>
  </section>
</template>

<style scoped>
.diff-row {
  display: grid;
  grid-template-columns: 2.5rem 3rem 1.25rem minmax(0, 1fr);
  align-items: baseline;
}
.diff-text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  min-height: 2rem;
}
.diff-row--added {
  --diff-color: #22c55e;
}
.diff-row--removed {
  --diff-color: #ef4444;
}
.diff-row--added,
.diff-row--removed {
  background-color: color-mix(in srgb, var(--diff-color) 12%, transparent);
}
.diff-highlight {
  border-radius: 0.125rem;
  background-color: color-mix(in srgb, var(--diff-color) 32%, transparent);
}
</style>
