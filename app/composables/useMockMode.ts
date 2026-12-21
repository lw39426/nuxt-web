import { computed, nextTick } from 'vue'
import { useCookie, useRuntimeConfig } from '#imports'
import { useAuthStore } from '~/stores/auth'
import { MOCK_COOKIE, MOCK_COOKIE_OPTIONS, MOCK_ON, resolveMockMode } from '../../shared/mockMode'

export function useMockMode() {
  const config = useRuntimeConfig()
  const mockCookie = useCookie<string | null>(MOCK_COOKIE, {
    ...MOCK_COOKIE_OPTIONS,
    encode: (value: string) => value,
    decode: (value: string) => value
  })
  const isDev = import.meta.dev === true
  const forced = computed(() => config.public.useMock === true)
  // SSR 与客户端共用模式 Cookie，强制模式始终优先。
  const enabled = computed(() =>
    resolveMockMode(forced.value, isDev, undefined, mockCookie.value === MOCK_ON)
  )

  async function toggle() {
    if (!import.meta.client || !isDev || forced.value) return
    // 直接提交浏览器 Cookie，避免旧的 ?mock=1/0 重定向缓存吞掉重复切换。
    mockCookie.value = enabled.value ? null : MOCK_ON
    useAuthStore().clearAuth()
    await nextTick()
    const url = new URL(window.location.href)
    url.searchParams.delete('mock')
    window.history.replaceState(window.history.state, '', url)
    window.location.reload()
  }

  return { isDev, forced, enabled, toggle }
}
