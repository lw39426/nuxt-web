export const MOCK_ON = '1'
export const MOCK_HEADER = 'x-mock-mode'
export const MOCK_COOKIE = 'mock_mode'
export const MOCK_COOKIE_OPTIONS = { path: '/', sameSite: 'lax' } as const
export const AUTH_COOKIES = {
  token: 'auth_token',
  refreshToken: 'refresh_token',
  user: 'auth_user'
} as const

/** 未指定或状态未变化时不重载页面，也不清理登录态。 */
export function mockModeChange(query: unknown, current: boolean): boolean | undefined {
  if (query !== MOCK_ON && query !== '0') return
  const next = query === MOCK_ON
  return next === current ? undefined : next
}

export const MOCK_READ_ONLY = '当前为 Mock 演示模式，仅支持浏览。请切换到真实接口后再操作。'

// 演示登录用于进入个人中心，收藏检查是使用 POST 的只读查询。
const demoPosts = new Set(['/auth/loginByUsername', '/auth/refreshToken', '/favorite/check'])

export function isMockWrite(method: string, path: string) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return false
  return method !== 'POST' || !demoPosts.has(path)
}

export function resolveMockMode(forced: boolean, dev: boolean, query: unknown, flag: boolean) {
  if (forced) return true
  if (!dev) return false
  return mockModeChange(query, flag) ?? flag
}
