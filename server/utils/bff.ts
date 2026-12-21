import {
  AUTH_COOKIES,
  MOCK_COOKIE,
  MOCK_HEADER,
  MOCK_ON,
  resolveMockMode
} from '../../shared/mockMode'
import type { H3Event } from 'h3'

/** 统一响应结构，与 Flask 后端及前端 useApi 约定保持一致 */
export interface BffResponse<T> {
  code: number
  message: string
  data: T
}

/** 代理请求可选配置 */
export interface ProxyOptions {
  /** 转发到 Flask 的方法，默认沿用当前请求的方法 */
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
  /** 显式指定 query，默认沿用当前请求的 query */
  query?: Record<string, any>
  /** 显式指定 body，默认在非 GET 请求时自动读取当前请求的 body */
  body?: any
  /** 是否透传浏览器 Cookie，默认 true */
  forwardCookie?: boolean
  /** 后端响应适配器：代理成功后对 data 做结构归一化（Mock 路径不经过） */
  transform?: (data: any) => any
}

/**
 * 从请求中解析出用于鉴权的 Token
 * 优先取 Authorization 请求头，其次回退到 auth_token Cookie
 */
export function resolveAuthToken(event: H3Event): string | null {
  const authHeader = getHeader(event, 'authorization')
  if (authHeader) {
    return authHeader.replace(/^Bearer\s+/i, '')
  }
  return getCookie(event, AUTH_COOKIES.token) || null
}

/**
 * 构造转发给 Flask 的请求头
 * 注入 Bearer Token、原始 User-Agent 与真实客户端 IP，便于后端鉴权与日志追踪
 */
function buildForwardHeaders(event: H3Event, forwardCookie: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json'
  }

  // 必须从当前 event 读取，不能使用服务端 fetch 默认 UA 或跨请求缓存。
  const userAgent = getHeader(event, 'user-agent')
  if (userAgent) headers['User-Agent'] = userAgent

  const token = resolveAuthToken(event)
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  if (forwardCookie) {
    const cookie = getHeader(event, 'cookie')
    if (cookie) headers.Cookie = cookie
  }

  // 保留完整链并追加真实连接对端，Flask 从右向左校验可信代理。
  // 不直接取客户端可伪造的第一个 XFF；入口 Nginx 必须覆盖外部转发头。
  const peerIp = getRequestIP(event, { xForwardedFor: false })
  if (peerIp) {
    const forwarded = getHeader(event, 'x-forwarded-for')?.trim()
    headers['X-Forwarded-For'] = forwarded ? `${forwarded}, ${peerIp}` : peerIp
  }

  return headers
}

/**
 * 判断当前请求是否使用 Mock 模式
 *
 * 优先级：环境变量 NUXT_PUBLIC_USE_MOCK=true > 开发环境下的 URL / 请求头 / Cookie 开关。
 * URL 开关仅开发环境生效，避免生产构建通过 ?mock=1 伪造登录与数据。
 *
 * @param event 当前请求上下文；用于读取 ?mock=1、x-mock-mode 与 mock_mode Cookie
 */
export function isMockMode(event?: H3Event): boolean {
  const forced = useRuntimeConfig().public.useMock === true
  if (forced || !import.meta.dev || !event) return forced
  const query = getQuery(event).mock
  // 只能通过页面切换退出演示，单次写请求不能用 ?mock=0 绕过只读限制。
  const flag =
    getHeader(event, MOCK_HEADER) === MOCK_ON || getCookie(event, MOCK_COOKIE) === MOCK_ON
  if (flag && event.method !== 'GET') return true
  return resolveMockMode(forced, import.meta.dev, query, flag)
}

/**
 * 代理请求到 Flask 后端
 * 成功时返回后端原始响应体；失败时抛出错误，由 withMockFallback 决定是否降级
 */
export async function proxyToBackend<T>(
  event: H3Event,
  path: string,
  options: ProxyOptions = {}
): Promise<BffResponse<T>> {
  const config = useRuntimeConfig()
  const method = options.method || (event.method as ProxyOptions['method']) || 'GET'
  const forwardCookie = options.forwardCookie !== false

  // 非 GET 请求在未显式传入 body 时，自动读取当前请求体转发
  let body = options.body
  if (body === undefined && method !== 'GET') {
    body = await readBody(event).catch(() => undefined)
  }

  // 拼接语义由 NUXT_API_SECRET_BASE 定义：
  // - 本地: http://127.0.0.1:5050/api/v1
  // - 线上: http://127.0.0.1:5000/api/v1（PM2 注入，直接走 Flask 宿主机端口）
  // 后端不可用时由此处抛错，由 withMockFallback 决定是否降级
  return await $fetch<BffResponse<T>>(path, {
    baseURL: config.apiSecretBase,
    method,
    query: options.query ?? getQuery(event),
    body,
    headers: buildForwardHeaders(event, forwardCookie),
    timeout: config.apiTimeout,
    retry: 0
  })
}

/**
 * BFF 核心方法：优先代理到 Flask，异常时降级返回本地 Mock 数据
 *
 * @param event   当前请求上下文
 * @param path    Flask 侧的相对路径（不含 /api/v1 前缀），如 '/home/data'
 * @param mock    Mock 数据工厂函数，仅在强制 Mock 或代理失败时调用
 * @param options 代理请求可选配置
 */
export async function withMockFallback<T>(
  event: H3Event,
  path: string,
  mock: () => T | Promise<T>,
  options: ProxyOptions = {}
): Promise<BffResponse<T>> {
  const buildMock = async (reason: string): Promise<BffResponse<T>> => {
    if (import.meta.dev) {
      console.info(`[BFF] ${path} 使用 Mock 数据（${reason}）`)
    }
    setResponseHeader(event, 'X-Data-Source', 'mock')
    return { code: 200, message: 'success', data: await mock() }
  }

  if (isMockMode(event)) {
    return buildMock('Mock 开关开启')
  }

  try {
    const res = await proxyToBackend<T>(event, path, options)
    // 后端响应结构归一化（如 data.data → products），仅代理路径生效
    if (options.transform) {
      res.data = options.transform(res.data)
    }
    setResponseHeader(event, 'X-Data-Source', 'backend')
    return res
  } catch (error: any) {
    const status = error?.status || error?.statusCode

    // 鉴权与客户端参数错误属于业务语义，必须原样透传，不能用 Mock 掩盖
    if (status === 401 || status === 403 || status === 422) {
      throw createError({
        statusCode: status,
        message: error?.data?.message || error?.statusMessage || '请求被拒绝',
        data: error?.data
      })
    }

    console.error(`[BFF] ${path} 代理失败:`, error?.message || error)
    return buildMock(`代理失败: ${status || 'network'}`)
  }
}

/**
 * 纯代理方法：不提供 Mock 降级，失败时直接抛出归一化错误
 * 适用于登录、支付等不允许返回假数据的写操作
 */
export async function proxyOnly<T>(
  event: H3Event,
  path: string,
  options: ProxyOptions = {}
): Promise<BffResponse<T>> {
  try {
    return await proxyToBackend<T>(event, path, options)
  } catch (error: any) {
    const status = error?.status || error?.statusCode || 502
    throw createError({
      statusCode: status,
      message: error?.data?.message || error?.statusMessage || '后端服务不可用',
      data: error?.data
    })
  }
}

/**
 * Mock 优先方法：仅在开启 Mock 模式时返回 Mock 数据，否则走纯代理
 *
 * 与 withMockFallback 的区别：代理失败时不降级到 Mock。
 * 适用于登录等不允许伪造结果的写操作，既支持无后端时的本地联调，
 * 又保证线上后端故障时不会签发假凭证
 *
 * @param event   当前请求上下文
 * @param path    Flask 侧的相对路径（不含 /api/v1 前缀）
 * @param mock    Mock 数据工厂函数，仅在使用 Mock 模式时调用
 * @param options 代理请求可选配置
 */
export async function withMockOrProxy<T>(
  event: H3Event,
  path: string,
  mock: () => T | Promise<T>,
  options: ProxyOptions = {}
): Promise<BffResponse<T>> {
  if (isMockMode(event)) {
    if (import.meta.dev) {
      console.info(`[BFF] ${path} 使用 Mock 数据（Mock 开关开启）`)
    }
    setResponseHeader(event, 'X-Data-Source', 'mock')
    return { code: 200, message: 'success', data: await mock() }
  }
  return await proxyOnly<T>(event, path, options)
}
