<script setup lang="ts">
import PageHeader from '~/components/ui/PageHeader.vue';
import TextDiffResult from '~/components/TextDiffResult.vue';
import { compareText } from '~/utils/textDiff';

const original = shallowRef('');
const revised = shallowRef('');
const onlyChanges = shallowRef(false);
const result = shallowRef<ReturnType<typeof compareText>>();
const error = shallowRef('');
const hasText = computed(() => original.value !== '' || revised.value !== '');
const originalInput = useTemplateRef<HTMLTextAreaElement>('originalInput');

watch([original, revised], () => {
  result.value = undefined;
  error.value = '';
});

function compare() {
  if (!hasText.value) return;
  try {
    result.value = compareText(original.value, revised.value);
    error.value = '';
  } catch (cause) {
    result.value = undefined;
    error.value = cause instanceof Error ? cause.message : '对比失败，请重试。';
  }
}

function clear() {
  original.value = '';
  revised.value = '';
  onlyChanges.value = false;
  originalInput.value?.focus();
}
</script>

<template>
  <div>
    <NuxtLink
      to="/profile/tools"
      class="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-fg-muted hover:text-skin"
    >
      <span class="i-lucide-arrow-left size-4" aria-hidden="true" />
      返回实用工具
    </NuxtLink>
    <PageHeader
      title="文本对比"
      subtitle="粘贴原文和修改稿，找出增删改动。文本仅在当前浏览器处理。"
      class="mt-3"
    />

    <form class="rounded-2xl border border-line bg-surface p-4 sm:p-6" @submit.prevent="compare">
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="min-w-0">
          <span class="mb-2 block text-sm font-semibold text-fg">原文</span>
          <textarea
            ref="originalInput"
            v-model="original"
            rows="9"
            spellcheck="false"
            placeholder="在此粘贴修改前的文章…"
            class="block w-full resize-y rounded-xl border border-line bg-surfaceMuted p-3 text-base leading-6 text-fg focus:border-skin focus:outline-none focus:ring-1 focus:ring-skin"
          />
        </label>
        <label class="min-w-0">
          <span class="mb-2 block text-sm font-semibold text-fg">修改稿</span>
          <textarea
            v-model="revised"
            rows="9"
            spellcheck="false"
            placeholder="在此粘贴修改后的文章…"
            class="block w-full resize-y rounded-xl border border-line bg-surfaceMuted p-3 text-base leading-6 text-fg focus:border-skin focus:outline-none focus:ring-1 focus:ring-skin"
          />
        </label>
      </div>
      <div class="mt-4 flex flex-wrap items-center gap-3">
        <UButton
          type="submit"
          :disabled="!hasText"
          icon="i-lucide-git-compare-arrows"
          class="min-h-11"
        >
          开始对比
        </UButton>
        <UButton
          type="button"
          :disabled="!hasText"
          variant="ghost"
          color="neutral"
          class="min-h-11"
          @click="clear"
        >
          清空
        </UButton>
      </div>
      <p v-if="error" role="alert" class="mt-3 text-sm text-error">{{ error }}</p>
    </form>

    <TextDiffResult
      v-if="result"
      v-model:only-changes="onlyChanges"
      :result="result"
      class="mt-5"
    />
  </div>
</template>
