<script setup lang="ts">
import AuthInput from '~/components/AuthInput.vue';
import { useLocalStorage } from '@vueuse/core';
import { useAuth } from '~/composables/useAuth';
import { useUiStore } from '~/stores/ui';
import { useAuthStore } from '~/stores/auth';

const uiStore = useUiStore();
const authStore = useAuthStore();
const toast = useToast();
const { loginByUsername, register, getCode } = useAuth();
const isOpen = computed(() => uiStore.authModalOpen);
const currentView = computed(() => uiStore.authModalView);
const isLoading = shallowRef(false);
const socialMethods = [
  {
    name: '微信',
    icon: 'i-carbon-logo-wechat',
    style: 'text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-900/20'
  },
  { name: 'GitHub', icon: 'i-carbon-logo-github', style: 'text-fg hover:bg-surface-muted' },
  {
    name: 'Google',
    icon: 'i-carbon-logo-google',
    style: 'text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20'
  }
];

function notifyUnavailable(method: string) {
  toast.add({
    id: 'auth-unavailable',
    title: `${method}登录暂未开放`,
    description: '请使用账号和密码登录',
    color: 'info'
  });
}
const loginForm = reactive({ username: '', password: '' });
const rememberedAccount = useLocalStorage('auth-remembered-account', '');
const rememberMe = ref(false);
const account = ref('');
const accountOptions = [
  { label: '快速选择账号', value: '', password: '' },
  { label: 'user', value: 'liwanwan', password: '111111' },
  { label: '运营账号 ops', value: 'ops', password: '123456' }
];

watch(account, (value) => {
  if (!value) return;
  loginForm.username = value;
  loginForm.password = accountOptions.find((option) => option.value === value)?.password || '';
});
const registerForm = reactive({
  phone: '',
  nickname: '',
  password: '',
  confirmPassword: '',
  captcha: ''
});
const loginTouched = reactive({ username: false, password: false });
const registerTouched = reactive({ phone: false, password: false, confirmPassword: false });
const captchaImage = shallowRef('');
const captchaError = shallowRef(false);
const captchaEnabled = shallowRef(false);
let captchaVersion = 0;

const loginErrors = computed(() => ({
  username: loginForm.username.trim() ? '' : '请输入用户名或注册手机号',
  password: loginForm.password.trim() ? '' : '请输入密码'
}));
const registerErrors = computed(() => ({
  phone: !registerForm.phone.trim()
    ? '请输入手机号'
    : /^1[3-9]\d{9}$/.test(registerForm.phone.trim())
      ? ''
      : '请输入正确的 11 位手机号',
  password: !registerForm.password.trim()
    ? '请输入密码'
    : registerForm.password.length < 6 || registerForm.password.length > 128
      ? '密码须为 6–128 个字符'
      : '',
  confirmPassword: !registerForm.confirmPassword
    ? '请再次输入密码'
    : registerForm.confirmPassword !== registerForm.password
      ? '两次输入的密码不一致'
      : ''
}));

function close() {
  if (!isLoading.value) uiStore.closeAuthModal();
}

function switchView(view: 'login' | 'register') {
  if (view === 'register' && uiStore.blockMockWrite()) return;
  if (!isLoading.value) uiStore.openAuthModal(view);
}

async function fetchCaptcha() {
  const version = ++captchaVersion;
  captchaImage.value = '';
  captchaError.value = false;
  try {
    const result = await getCode();
    if (version !== captchaVersion) return;
    captchaEnabled.value = result?.isOpen === true;
    if (!captchaEnabled.value) {
      registerForm.captcha = '';
      return;
    }
    captchaImage.value = result?.image || '';
    captchaError.value = !captchaImage.value;
  } catch {
    if (version === captchaVersion) captchaError.value = true;
  }
}

// 关闭时清空所有输入，切换视图时允许注册手机号带回登录。
watch(
  [isOpen, currentView],
  ([open, view]) => {
    loginTouched.username = loginTouched.password = false;
    registerTouched.phone = registerTouched.password = registerTouched.confirmPassword = false;
    loginForm.password = '';
    registerForm.password = registerForm.confirmPassword = registerForm.captcha = '';
    captchaVersion++;
    captchaEnabled.value = false;
    captchaImage.value = '';
    captchaError.value = false;
    if (!open) {
      account.value = '';
      rememberMe.value = false;
      loginForm.username = '';
      registerForm.phone = '';
      registerForm.nickname = '';
    }
    if (open && view === 'login' && !loginForm.username && rememberedAccount.value) {
      loginForm.username = rememberedAccount.value;
      rememberMe.value = true;
    }
    if (open && view === 'register') void fetchCaptcha();
  },
  { immediate: true }
);
onUnmounted(() => {
  captchaVersion++;
});

async function handleLogin() {
  if (isLoading.value) return;
  loginTouched.username = loginTouched.password = true;
  if (Object.values(loginErrors.value).some(Boolean)) return;
  isLoading.value = true;
  try {
    const username = loginForm.username.trim();
    const result = await loginByUsername({ username, password: loginForm.password });
    if (!result?.access_token) throw new Error('登录响应异常，请重试');
    rememberedAccount.value = rememberMe.value ? username : '';
    authStore.setAuth({
      token: result.access_token,
      refreshToken: result.refresh_token,
      user: result.user || { id: 0, username }
    });
    uiStore.closeAuthModal();
    toast.add({ id: 'auth-login', title: '登录成功', color: 'success' });
  } catch (error) {
    toast.add({
      id: 'auth-login',
      title: '登录失败',
      description: (error as Error).message || '请稍后重试',
      color: 'error'
    });
  } finally {
    isLoading.value = false;
  }
}

async function handleRegister() {
  if (isLoading.value) return;
  registerTouched.phone = registerTouched.password = registerTouched.confirmPassword = true;
  if (Object.values(registerErrors.value).some(Boolean)) return;
  isLoading.value = true;
  try {
    const phone = registerForm.phone.trim();
    await register({
      username: phone,
      phone,
      password: registerForm.password,
      ...(registerForm.nickname.trim() ? { nickname: registerForm.nickname.trim() } : {}),
      ...(captchaEnabled.value && registerForm.captcha.trim()
        ? { code: registerForm.captcha.trim() }
        : {})
    });
    loginForm.username = phone;
    uiStore.openAuthModal('login');
    toast.add({
      id: 'auth-register',
      title: '注册成功',
      description: '请使用手机号和密码登录',
      color: 'success'
    });
  } catch (error) {
    toast.add({
      id: 'auth-register',
      title: '注册失败',
      description: (error as Error).message || '请稍后重试',
      color: 'error'
    });
    registerForm.captcha = '';
    void fetchCaptcha();
  } finally {
    isLoading.value = false;
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="auth-modal">
      <div v-if="isOpen" class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
        <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" @click="close" />
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-dialog-title"
          :aria-busy="isLoading"
          class="auth-panel relative max-h-[calc(100dvh-2rem)] w-full max-w-[430px] lg:max-w-[390px] overflow-y-auto rounded-2xl bg-surface p-6 shadow-2xl sm:p-8"
          @keydown.esc="close"
        >
          <button
            type="button"
            aria-label="关闭登录注册弹窗"
            :disabled="isLoading"
            class="absolute right-4 top-4 grid size-9 place-items-center rounded-full text-fg-subtle hover:bg-surface-muted hover:text-fg disabled:opacity-50"
            @click="close"
          >
            <span class="i-carbon-close size-5" aria-hidden="true" />
          </button>
          <h2 id="auth-dialog-title" class="pr-8 text-lg font-semibold text-fg">
            {{ currentView === 'login' ? '欢迎回来 👋🏻' : '创建账号' }}
          </h2>
          <p v-if="currentView === 'login'" class="mt-2 text-sm text-fg-muted">
            手机号将作为你的登录用户名
          </p>
          <p v-if="currentView === 'register'" class="mt-2 text-sm text-fg-muted">
            使用用户名或注册手机号和密码登录
          </p>

          <form
            v-if="currentView === 'login'"
            class="mt-6 space-y-4"
            novalidate
            @submit.prevent="handleLogin"
          >
            <div>
              <label for="auth-quick-account" class="sr-only">快速选择账号</label>
              <BaseSelect
                id="auth-quick-account"
                v-model="account"
                :options="accountOptions"
                placeholder="快速选择账号"
                :disabled="isLoading"
              />
            </div>
            <AuthInput
              v-model="loginForm.username"
              label="用户名或手机号"
              autocomplete="username"
              placeholder="请输入用户名或注册手机号"
              required
              :disabled="isLoading"
              :error="loginTouched.username ? loginErrors.username : ''"
              @blur="loginTouched.username = true"
            />
            <AuthInput
              v-model="loginForm.password"
              label="密码"
              type="password"
              autocomplete="current-password"
              placeholder="请输入密码"
              required
              :disabled="isLoading"
              :error="loginTouched.password ? loginErrors.password : ''"
              @blur="loginTouched.password = true"
            />
            <div class="flex items-center justify-between text-sm">
              <label class="inline-flex items-center gap-2 text-fg-muted">
                <input
                  v-model="rememberMe"
                  type="checkbox"
                  :disabled="isLoading"
                  class="size-4 rounded border-line accent-blue-600"
                />
                记住账号
              </label>
              <button
                type="button"
                :disabled="isLoading"
                class="font-medium text-blue-600 hover:text-blue-500"
                @click="
                  toast.add({
                    id: 'auth-forgot-password',
                    title: '密码找回暂未开放',
                    color: 'info'
                  })
                "
              >
                忘记密码?
              </button>
            </div>
            <button type="submit" :disabled="isLoading" class="auth-submit">
              {{ isLoading ? '正在登录…' : '登录' }}
            </button>

            <div class="flex items-center gap-4 py-1 text-fg-subtle">
              <span class="h-px flex-1 bg-line" />
              <span class="text-sm">其他登录方式</span>
              <span class="h-px flex-1 bg-line" />
            </div>
            <div class="flex items-center justify-center gap-4">
              <button
                v-for="method in socialMethods"
                :key="method.name"
                type="button"
                :aria-label="`${method.name}登录`"
                :disabled="isLoading"
                class="grid size-9 place-items-center rounded-full transition hover:scale-105"
                :class="method.style"
                @click="notifyUnavailable(method.name)"
              >
                <span :class="method.icon" class="size-6" aria-hidden="true" />
              </button>
            </div>
            <p class="pt-1 text-center text-sm text-fg-muted">
              还没有账号？
              <button
                type="button"
                class="font-medium text-skin hover:underline disabled:opacity-50"
                :disabled="isLoading"
                @click="switchView('register')"
              >
                创建账号
              </button>
            </p>
          </form>

          <form v-else class="mt-5 space-y-3.5" novalidate @submit.prevent="handleRegister">
            <AuthInput
              v-model="registerForm.phone"
              label="手机号"
              type="tel"
              inputmode="numeric"
              autocomplete="tel-national"
              maxlength="11"
              placeholder="请输入手机号"
              required
              :disabled="isLoading"
              :error="registerTouched.phone ? registerErrors.phone : ''"
              @blur="registerTouched.phone = true"
            />
            <AuthInput
              v-model="registerForm.nickname"
              label="昵称（选填）"
              autocomplete="nickname"
              placeholder="留空时自动生成昵称"
              :disabled="isLoading"
            />
            <AuthInput
              v-model="registerForm.password"
              label="密码"
              type="password"
              autocomplete="new-password"
              maxlength="128"
              placeholder="设置密码（6–128 个字符）"
              required
              :disabled="isLoading"
              :error="registerTouched.password ? registerErrors.password : ''"
              @blur="registerTouched.password = true"
            />
            <AuthInput
              v-model="registerForm.confirmPassword"
              label="确认密码"
              type="password"
              autocomplete="new-password"
              placeholder="请再次输入密码"
              required
              :disabled="isLoading"
              :error="registerTouched.confirmPassword ? registerErrors.confirmPassword : ''"
              @blur="registerTouched.confirmPassword = true"
            />
            <div v-if="captchaEnabled" class="flex items-start gap-3">
              <div class="min-w-0 flex-1">
                <AuthInput
                  v-model="registerForm.captcha"
                  label="图形验证码"
                  autocomplete="off"
                  placeholder="请输入图形验证码"
                  :disabled="isLoading"
                />
              </div>
              <button
                type="button"
                aria-label="刷新图形验证码"
                :disabled="isLoading"
                class="flex h-12 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-surface-muted text-xs text-fg-muted lg:h-11"
                @click="fetchCaptcha"
              >
                <img
                  v-if="captchaImage"
                  :src="captchaImage"
                  alt="图形验证码"
                  class="h-full w-full object-cover"
                />
                <span v-else>{{ captchaError ? '加载失败，点击重试' : '加载中…' }}</span>
              </button>
            </div>
            <button type="submit" :disabled="isLoading" class="auth-submit">
              {{ isLoading ? '正在注册…' : '创建账号' }}
            </button>
            <p class="text-center text-sm text-fg-muted">
              已有账号？
              <button
                type="button"
                class="font-medium text-skin hover:underline disabled:opacity-50"
                :disabled="isLoading"
                @click="switchView('login')"
              >
                立即登录
              </button>
            </p>
          </form>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.auth-submit {
  display: flex;
  width: 100%;
  min-height: 48px;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: #2563eb;
  color: white;
  font-weight: 600;
  box-shadow: 0 8px 18px rgb(37 99 235 / 20%);
}
.auth-submit:hover {
  background: #3b82f6;
}
.auth-submit:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 3px;
}
.auth-submit:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
@media (min-width: 1024px) {
  .auth-submit {
    min-height: 44px;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .auth-modal-enter-active,
  .auth-modal-leave-active {
    transition: opacity 180ms ease;
  }
  .auth-modal-enter-from,
  .auth-modal-leave-to {
    opacity: 0;
  }
}
</style>
