import type { ApiResponse } from '~/types/api'
import { useAuthStore } from '~/stores/auth'
import { useUiStore } from '~/stores/ui'
import { useCookie, useToast } from '#imports'
import { useMockMode } from './useMockMode'
import { AUTH_COOKIES, isMockWrite, MOCK_HEADER, MOCK_ON, MOCK_READ_ONLY } from '#shared/mockMode'

let uploadRequestSequence = 0

export interface ApiError {
  code?: number
  message: string
}

export interface ApiRequestOptions {
  skipAuthRefresh?: boolean
  suppressErrorToast?: boolean
  /**
   * 请求作用域：相同指纹的请求默认复用同一 Promise；传入不同作用域可避免
   * 不同会话（如切换账号后）误用旧账号仍在执行的请求结果。
   * 不传时保持既有全局去重行为，其他调用方无需改动。
   */
  scope?: string
}

/**
 * 创建通用的 API 客户端，自动附加 baseURL、凭据与 Bearer Token
 */
// 全局的静默刷新锁，防止多个 401 请求触发多次 refresh
function createRefreshState(session: number) {
  return { session, promise: null as Promise<boolean> | null }
}
let clientRefreshState = createRefreshState(0)
// 全局错误提示防抖缓存，避免满屏弹窗
const errorToastCache = new Set<string>()
// 全局请求队列（Promise Lock 机制），防止完全相同的并发请求
const clientRequestLocks = new Map<string, Promise<any>>()

export function useApi() {
  // SSR 不能复用其他用户的请求或刷新任务；浏览器内保持原有去重行为。
  const requestLocks = import.meta.server ? new Map<string, Promise<any>>() : clientRequestLocks
  const serverRefreshState = import.meta.server ? createRefreshState(0) : null
  // 仅 SSR 透传当前请求的 UA；浏览器仍由自身自动发送，禁止手动覆盖。
  const requestHeaders = import.meta.server ? useRequestHeaders(['user-agent']) : {}
  // 所有请求均走 Nuxt 自身的 API 路由（server/api/）
  const authStore = import.meta.client ? useAuthStore() : null
  const uiStore = import.meta.client || import.meta.dev ? useUiStore() : null
  const tokenCookie = useCookie<string | null>(AUTH_COOKIES.token)
  const refreshTokenCookie = useCookie<string | null>(AUTH_COOKIES.refreshToken)
  const { enabled } = useMockMode()
  const toast = import.meta.client ? useToast() : null

  // 前端统一直连 Nuxt server routes（server/api/v1/ 下的 BFF 路由），
  // 请求自然进入 withMockFallback 链路（Mock 兜底 / 后端代理 / 错误透传）；
  // 服务端到后端的地址由 NUXT_API_SECRET_BASE 按环境配置
  const baseURL = '/api/v1'

  // if (import.meta.dev) {
  //   console.log(`[${import.meta.server ? 'SERVER' : 'CLIENT'}] 当前请求 baseURL:`, baseURL)
  // }
  const client = $fetch.create({
    baseURL,
    credentials: 'include',
    headers: requestHeaders,
    // 关闭 ofetch 默认重试：ofetch 对 GET 请求在 502/503/504 等状态下会自动重试 1 次，
    // 导致同一个接口在后端不可用时发出两次请求。重试与降级已由 BFF 层统一处理。
    retry: 0,
    onRequest({ options }) {
      if (import.meta.dev && uiStore) {
        const revision = uiStore.pageRevision
        options.onResponse = ({ request, response }) => {
          const path = typeof request === 'string' ? request.split('?')[0] : undefined
          if (path) uiStore.recordDataSource(path, response.headers.get('x-data-source'), revision)
        }
      }
      if (import.meta.dev && enabled.value) {
        const headers = new Headers(options.headers)
        headers.set(MOCK_HEADER, MOCK_ON)
        options.headers = headers
      }
      // 优先从内存状态中获取 token，其次从 cookie 获取
      const t = authStore?.sessionVersion ? authStore.token : authStore?.token || tokenCookie.value
      if (t) {
        const headers = new Headers(options.headers)
        headers.set('Authorization', `Bearer ${t}`)
        options.headers = headers
      }
    }
  })

  /**
   * 统一错误处理与 Toast 提示
   *
   * 区分两类错误：
   * 1. 网络层错误（服务端无响应、DNS 失败、超时）→ 友好提示，不暴露内部 URL
   * 2. 业务层错误（HTTP 4xx/5xx 且有响应体）→ 展示服务端返回的消息
   */
  function handleError(e: any, suppressErrorToast = false): never {
    const statusCode = e?.status || e?.code
    const rawMessage = e?.data?.message || e?.message || ''

    // 判断是否为网络层错误：无状态码，或错误信息包含浏览器 fetch 失败的特征
    const isNetworkError =
      !statusCode ||
      statusCode === 0 ||
      /Failed to fetch|fetch failed|NetworkError|ECONNREFUSED|timeout/i.test(rawMessage)

    const err: ApiError = {
      message: isNetworkError
        ? '网络连接失败，请检查网络后重试'
        : (statusCode === 413 ? '图片超出服务器上传限制，请缩小后重试' : rawMessage) ||
          '系统繁忙，请稍后再试',
      code: statusCode
    }

    // 在客户端使用 Nuxt UI 的 Toast 弹出错误提示
    if (!suppressErrorToast && import.meta.client && toast && err.code !== 401) {
      // 构造唯一错误标识，防抖处理
      const errorKey = `${err.code || 'unknown'}_${err.message}`

      if (!errorToastCache.has(errorKey)) {
        errorToastCache.add(errorKey)

        toast.add({
          id: `api-error-${err.code || 'global'}`, // 同一个 id 在 Nuxt UI 中会替换掉旧弹窗，而不是堆叠
          title: isNetworkError ? '网络异常' : '请求失败',
          description: err.message,
          color: 'error'
        })

        // 2秒后清除该错误标识，允许再次触发同样的提示
        setTimeout(() => {
          errorToastCache.delete(errorKey)
        }, 2000)
      }
    }

    throw err
  }

  /**
   * 核心请求包装函数（含 401 静默刷新及竞态锁逻辑）
   */
  async function request<T>(
    url: string,
    options: any,
    requestOptions: ApiRequestOptions = {}
  ): Promise<T> {
    if (enabled.value && isMockWrite(options.method, url)) {
      uiStore?.blockMockWrite()
      throw { code: 403, message: MOCK_READ_ONLY }
    }
    // 生成唯一请求指纹 (Method + URL + Params + Body)；作用域用于隔离不同会话
    const uploadScope = options.body instanceof FormData ? `_upload_${++uploadRequestSequence}` : ''
    const scope = requestOptions.scope ? `_${requestOptions.scope}` : ''
    const pageScope = import.meta.dev && options.method === 'GET' ? uiStore?.pageRevision : 0
    const session = authStore?.sessionVersion ?? 0
    const isCurrentSession = () => session === (authStore?.sessionVersion ?? 0)
    const requestKey = `${session}_${pageScope}_${options.method || 'GET'}_${url}_${JSON.stringify(options.params || {})}_${JSON.stringify(options.body || {})}${scope}${uploadScope}`

    // 如果已经有完全相同的请求在进行中，直接复用它的 Promise，防止并发竞态
    if (requestLocks.has(requestKey)) {
      if (import.meta.dev) {
        console.log(`🚀 [Request Queue] 命中并发请求锁，复用请求:`, url)
      }
      return requestLocks.get(requestKey)
    }

    const execute = async (): Promise<T> => {
      try {
        const response = await client<ApiResponse<T>>(url, options)
        if (response.code !== 200) {
          throw {
            message: response.message || '业务处理失败',
            code: response.code
          }
        }
        return response.data
      } catch (e: any) {
        if (!isCurrentSession()) return handleError(e, true)
        const statusCode = e?.status || e?.code
        const isUnauthorized = statusCode === 401

        // 非 401 错误，直接走全局错误处理
        if (!isUnauthorized || requestOptions.skipAuthRefresh) {
          return handleError(e, requestOptions.suppressErrorToast)
        }

        // 处理 401 静默刷新
        if (import.meta.client && clientRefreshState.session !== session) {
          clientRefreshState = createRefreshState(session)
        }
        const refreshState = serverRefreshState ?? clientRefreshState
        if (!refreshState.promise) {
          // 如果当前没有刷新任务，发起刷新
          refreshState.promise = new Promise((resolve) => {
            if (import.meta.dev) {
              console.log('🔄 检测到 401，开始静默刷新 Token...')
            }
            // 长期挂载的页面可能仍持有切换前的 Cookie 引用。
            const rt = session ? authStore?.refreshToken : refreshTokenCookie.value

            if (!rt) {
              refreshState.promise = null
              resolve(false)
              return
            }
            ;(async () => {
              try {
                // 注意：这里必须使用无拦截器的 fetch 或者特定逻辑，防止死循环
                // 且不带 Bearer，因为我们要传 refresh_token
                const refreshRes = await $fetch<ApiResponse<{ access_token: string }>>(
                  '/api/v1/auth/refreshToken',
                  {
                    method: 'POST',
                    headers: {
                      ...requestHeaders,
                      ...(import.meta.dev && enabled.value ? { [MOCK_HEADER]: MOCK_ON } : {}),
                      Authorization: `Bearer ${rt}`
                    }
                  }
                )

                if (!isCurrentSession()) return resolve(false)
                if (refreshRes.code === 200 && refreshRes.data?.access_token) {
                  // 刷新成功，更新 token 状态
                  authStore?.setAuth({
                    token: refreshRes.data.access_token,
                    refreshToken: rt,
                    user: null
                  })
                  if (import.meta.dev) {
                    console.log('✅ Token 刷新成功')
                  }
                  resolve(true)
                } else {
                  throw new Error('刷新失败')
                }
              } catch (err) {
                if (!isCurrentSession()) return resolve(false)
                console.error('❌ Token 刷新失败，需重新登录', err)
                authStore?.clearAuth()
                if (import.meta.client) {
                  uiStore?.openAuthModal('login')
                }
                resolve(false)
              } finally {
                // 请求完成，释放锁
                refreshState.promise = null
              }
            })()
          })
        }

        // 等待刷新结果（不管是第一个发起刷新的请求，还是后续被挂起的并发请求，都 await 同一个 Promise）
        const refreshSuccess = await refreshState.promise

        if (refreshSuccess && isCurrentSession()) {
          // 刷新成功后，重试原请求
          // 此时 client 的 onRequest 拦截器会自动读取新的 token
          try {
            const retryResponse = await client<ApiResponse<T>>(url, options)
            if (retryResponse.code !== 200) {
              throw { message: retryResponse.message || '业务处理失败', code: retryResponse.code }
            }
            return retryResponse.data
          } catch (retryErr) {
            return handleError(retryErr, requestOptions.suppressErrorToast)
          }
        } else {
          // 刷新失败，说明登录已经失效
          return handleError(
            { message: '登录已过期，请重新登录', code: 401 },
            requestOptions.suppressErrorToast
          )
        }
      }
    }

    // 将当前执行的 Promise 存入锁中
    const promise = execute()
    requestLocks.set(requestKey, promise)

    try {
      return await promise
    } finally {
      // 请求完成（无论成功失败），释放锁
      requestLocks.delete(requestKey)
    }
  }

  /**
   * 发送 GET 请求
   */
  function get<T>(
    url: string,
    params?: Record<string, any>,
    requestOptions?: ApiRequestOptions
  ): Promise<T> {
    return request<T>(url, { method: 'GET', params }, requestOptions)
  }

  /**
   * 发送 POST 请求
   */
  function post<T>(
    url: string,
    body?: Record<string, any> | FormData,
    requestOptions?: ApiRequestOptions
  ): Promise<T> {
    return request<T>(url, { method: 'POST', body }, requestOptions)
  }

  /**
   * 发送 PUT 请求
   */
  function put<T>(
    url: string,
    body?: Record<string, any> | FormData,
    requestOptions?: ApiRequestOptions
  ): Promise<T> {
    return request<T>(url, { method: 'PUT', body }, requestOptions)
  }

  /**
   * 发送 DELETE 请求
   */
  function del<T>(url: string, requestOptions?: ApiRequestOptions): Promise<T> {
    return request<T>(url, { method: 'DELETE' }, requestOptions)
  }

  return { get, post, put, del }
}
