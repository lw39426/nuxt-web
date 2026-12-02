<script setup lang="ts">
import PageHeader from '~/components/ui/PageHeader.vue';
</script>

<template>
  <div>
    <NuxtLink
      to="/profile/tools"
      class="inline-flex min-h-11 items-center gap-1 text-sm text-fg-muted hover:text-skin"
    >
      <span class="i-lucide-arrow-left size-4" aria-hidden="true" />返回实用工具
    </NuxtLink>
    <PageHeader title="PDF 转图片" subtitle="文件仅在当前浏览器处理，无需上传。" class="mt-3" />
    <PdfImageConverter />
  </div>
</template>
