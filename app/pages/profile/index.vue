<script setup lang="ts">
definePageMeta({
  middleware: 'auth'
});

onMounted(() => {
  navigateTo('/profile/account', { replace: true });
});
</script>

<template>
  <ProfileLoading label="正在进入个人中心…" />
</template>
