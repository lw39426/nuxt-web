<script setup lang="ts">
withDefaults(defineProps<{ label?: string }>(), { label: '正在加载个人资料…' });

const mounted = shallowRef(false);
onMounted(() => {
  mounted.value = true;
});
</script>

<template>
  <div class="profile-loading" :class="{ 'profile-loading--mounted': mounted }" role="status">
    <div class="runner-scene" aria-hidden="true">
      <div class="runner-shadow" />
      <div class="runner">
        <div class="runner-ear ear-back" />
        <div class="runner-ear ear-front" />
        <div class="runner-arm arm-back" />
        <div class="runner-body" />
        <div class="runner-foot foot-back" />
        <div class="runner-foot foot-front" />
        <div class="runner-head">
          <span class="runner-eye" />
          <span class="runner-cheek" />
        </div>
        <div class="runner-scarf" />
        <div class="runner-arm arm-front" />
      </div>
      <span class="runner-dash dash-one" />
      <span class="runner-dash dash-two" />
    </div>
    <p class="mt-4 text-sm text-fg-muted">{{ label }}</p>
  </div>
</template>

<style scoped>
.profile-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 260px;
  padding: 32px 16px;
  opacity: 0;
}
.profile-loading--mounted {
  /* 服务端首屏不启动计时，等客户端挂载后才开始计算显示延迟。 */
  animation: profile-loading-reveal 160ms ease-out 220ms both;
}
@keyframes profile-loading-reveal {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
.runner-scene {
  position: relative;
  width: 144px;
  height: 112px;
  color: var(--skin-accent);
}
.runner {
  position: absolute;
  left: 42px;
  top: 8px;
  width: 64px;
  height: 92px;
  animation: runner-bounce 360ms ease-in-out infinite alternate;
}
.runner-head,
.runner-body,
.runner-ear,
.runner-arm,
.runner-foot {
  position: absolute;
  background: var(--surface);
  border: 2px solid currentColor;
}
.runner-head {
  top: 22px;
  left: 7px;
  width: 51px;
  height: 40px;
  border-radius: 48% 55% 45% 45%;
  transform: rotate(-8deg);
}
.runner-ear {
  top: 0;
  width: 14px;
  height: 34px;
  border-radius: 80% 80% 25% 25%;
  transform-origin: bottom center;
}
.ear-back {
  left: 13px;
  transform: rotate(-28deg);
  background: var(--skin-chip-bg);
}
.ear-front {
  left: 31px;
  transform: rotate(-12deg);
}
.runner-body {
  left: 13px;
  top: 52px;
  width: 33px;
  height: 33px;
  border-radius: 45%;
  background: var(--skin-chip-bg);
}
.runner-eye {
  position: absolute;
  right: 12px;
  top: 12px;
  width: 4px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}
.runner-cheek {
  position: absolute;
  right: 6px;
  top: 22px;
  width: 10px;
  height: 5px;
  border-radius: 50%;
  background: var(--skin-chip-border);
}
.runner-scarf {
  position: absolute;
  top: 55px;
  left: -3px;
  width: 46px;
  height: 8px;
  border-radius: 4px;
  background: currentColor;
  transform: rotate(-8deg);
}
.runner-arm {
  top: 61px;
  left: 26px;
  width: 13px;
  height: 24px;
  border-radius: 10px;
  transform-origin: center 4px;
  animation: runner-stride 360ms ease-in-out infinite alternate;
}
.runner-foot {
  left: 24px;
  top: 76px;
  width: 22px;
  height: 13px;
  border-radius: 10px;
  transform-origin: 3px center;
  animation: runner-stride 360ms ease-in-out infinite alternate-reverse;
}
.arm-back,
.foot-back {
  animation-delay: -360ms;
  background: var(--skin-chip-bg);
}
.runner-shadow {
  position: absolute;
  left: 42px;
  bottom: 8px;
  width: 60px;
  height: 7px;
  border-radius: 50%;
  background: var(--skin-chip-border);
  opacity: 0.35;
  animation: runner-shadow 360ms ease-in-out infinite alternate;
}
.runner-dash {
  position: absolute;
  left: 16px;
  top: 61px;
  width: 16px;
  height: 2px;
  border-radius: 2px;
  background: currentColor;
  animation: runner-dash 720ms ease-out infinite;
}
.dash-two {
  top: 76px;
  left: 10px;
  animation-delay: -360ms;
}
@keyframes runner-bounce {
  to {
    transform: translateY(-5px) rotate(3deg);
  }
}
@keyframes runner-stride {
  from {
    transform: rotate(-38deg);
  }
  to {
    transform: rotate(38deg);
  }
}
@keyframes runner-shadow {
  to {
    transform: scaleX(0.75);
    opacity: 0.18;
  }
}
@keyframes runner-dash {
  from {
    transform: translateX(4px);
    opacity: 0.6;
  }
  to {
    transform: translateX(-10px);
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .profile-loading {
    animation-duration: 0ms;
  }
  .runner,
  .runner-arm,
  .runner-foot,
  .runner-shadow,
  .runner-dash {
    animation: none;
  }
  .runner-dash {
    display: none;
  }
}
</style>
