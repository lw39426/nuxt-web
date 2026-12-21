import { AUTH_COOKIES } from '#shared/mockMode'
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useCookie } from '#imports'

export interface AuthUser {
  id: number
  username: string
  nickname?: string | null
  avatar?: string | null
  bg_cover?: string | null
}

export const useAuthStore = defineStore('auth', () => {
  // 状态
  const token = ref<string | null>(null)
  const refreshToken = ref<string | null>(null)
  const user = ref<AuthUser | null>(null)
  // 只在登录、换号或退出时递增，静默刷新和资料编辑沿用当前会话。
  const sessionVersion = ref(0)

  // 初始化时从 Cookie 读取（SSR 服务端读请求 Cookie，客户端读浏览器 Cookie）
  // 用户信息一并持久化，刷新页面后导航栏仍能展示正确的用户名/头像首字母
  const initAuthFromCookie = () => {
    const tokenCookie = useCookie<string | null>(AUTH_COOKIES.token)
    const refreshTokenCookie = useCookie<string | null>(AUTH_COOKIES.refreshToken)
    const userCookie = useCookie<AuthUser | null>(AUTH_COOKIES.user)
    token.value = tokenCookie.value
    refreshToken.value = refreshTokenCookie.value
    user.value = userCookie.value ?? null
  }

  // 设置认证信息（写入内存与 Cookie）
  const setAuth = (next: {
    token?: string | null
    refreshToken?: string | null
    user?: AuthUser | null
  }) => {
    const newSession =
      (!isAuthenticated.value && !!(next.token || next.refreshToken)) ||
      (!!next.user && (!!next.token || next.user.id !== user.value?.id))
    token.value = next.token ?? token.value
    refreshToken.value = next.refreshToken ?? (newSession ? null : refreshToken.value)
    user.value = next.user ?? user.value

    // 写入 Cookie（自动仅在客户端执行）
    if (import.meta.client) {
      const tokenCookie = useCookie<string | null>(AUTH_COOKIES.token)
      const refreshTokenCookie = useCookie<string | null>(AUTH_COOKIES.refreshToken)
      const userCookie = useCookie<AuthUser | null>(AUTH_COOKIES.user)
      tokenCookie.value = token.value
      refreshTokenCookie.value = refreshToken.value
      userCookie.value = user.value
    }
    if (newSession) sessionVersion.value++
  }

  // 清除认证信息
  const clearAuth = () => {
    token.value = null
    refreshToken.value = null
    user.value = null

    if (import.meta.client) {
      for (const name of Object.values(AUTH_COOKIES)) {
        useCookie<string | null>(name).value = null
      }
    }
    sessionVersion.value++
  }

  // 计算属性：是否已登录
  const isAuthenticated = computed(() => {
    return !!(token.value || refreshToken.value)
  })

  return {
    // 状态
    token,
    refreshToken,
    user,
    // 计算属性
    isAuthenticated,
    sessionVersion,
    // 方法
    initAuthFromCookie,
    setAuth,
    clearAuth
  }
})
