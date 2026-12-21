import {
  AUTH_COOKIES,
  isMockWrite,
  MOCK_COOKIE,
  MOCK_COOKIE_OPTIONS,
  MOCK_ON,
  MOCK_READ_ONLY,
  mockModeChange
} from '../../shared/mockMode'

export default defineEventHandler((event) => {
  const path = getRequestURL(event).pathname
  if (path.startsWith('/api/')) {
    // 在读取请求体、通用代理或任何业务处理之前拦截，覆盖直接调用 API 的情况。
    if (isMockWrite(event.method, path.replace(/^\/api\/v1(?=\/)/, '')) && isMockMode(event)) {
      throw createError({ statusCode: 403, message: MOCK_READ_ONLY })
    }
    return
  }

  if (!import.meta.dev || event.method !== 'GET' || useRuntimeConfig().public.useMock) return
  const current = getCookie(event, MOCK_COOKIE) === MOCK_ON
  const next = mockModeChange(getQuery(event).mock, current)
  if (next === undefined) return

  setResponseHeader(event, 'Cache-Control', 'no-store')
  if (next) setCookie(event, MOCK_COOKIE, MOCK_ON, MOCK_COOKIE_OPTIONS)
  else deleteCookie(event, MOCK_COOKIE, MOCK_COOKIE_OPTIONS)
  for (const key of Object.values(AUTH_COOKIES)) deleteCookie(event, key, { path: '/' })
  // 下一次请求才能读到新 Cookie，避免首屏使用切换前的登录态。
  const url = getRequestURL(event)
  url.searchParams.delete('mock')
  return sendRedirect(event, url.pathname.replace(/^\/+/, '/') + url.search, 302)
})
