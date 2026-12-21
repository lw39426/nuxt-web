import { createError, defineEventHandler, type H3Event } from 'h3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { withMockFallback, withMockOrProxy } from '../../../server/utils/bff'

const upstream = vi.fn()
let mock = false

beforeEach(() => {
  mock = false
  upstream.mockReset().mockRejectedValue({ status: 503, data: { message: '接口维护中' } })
  vi.stubGlobal('$fetch', upstream)
  vi.stubGlobal('defineEventHandler', defineEventHandler)
  vi.stubGlobal('createError', createError)
  vi.stubGlobal('withMockFallback', withMockFallback)
  vi.stubGlobal('withMockOrProxy', withMockOrProxy)
  vi.stubGlobal('useRuntimeConfig', () => ({ public: {} }))
  vi.stubGlobal('getQuery', () => ({}))
  vi.stubGlobal('getCookie', (_event: H3Event, name: string) =>
    name === 'mock_mode' && mock ? '1' : undefined
  )
  vi.stubGlobal('getHeader', () => undefined)
  vi.stubGlobal('getRequestIP', () => '127.0.0.1')
  vi.stubGlobal('getRouterParam', () => '1')
  vi.stubGlobal('readBody', async () => ({ item_type: 'product', item_code: 'test' }))
  vi.stubGlobal('setResponseHeader', vi.fn())
})

afterEach(() => vi.unstubAllGlobals())

describe('私有数据不自动降级', () => {
  it.each([
    ['用户资料', () => import('../../../server/api/v1/user/info.get')],
    ['个人摘要', () => import('../../../server/api/v1/user/profile.get')],
    ['地址列表', () => import('../../../server/api/v1/user/addresses.get')],
    ['默认地址', () => import('../../../server/api/v1/user/addresses/default.get')],
    ['收藏列表', () => import('../../../server/api/v1/favorite/list.get')],
    ['收藏数量', () => import('../../../server/api/v1/favorite/count.get')],
    ['收藏检查', () => import('../../../server/api/v1/favorite/check.post')],
    ['订单列表', () => import('../../../server/api/v1/orders/index.get')],
    ['订单详情', () => import('../../../server/api/v1/orders/[id].get')],
    ['购物车', () => import('../../../server/api/v1/cart/list.get')],
    ['签到状态', () => import('../../../server/api/v1/checkin/status.get')],
    ['收集状态', () => import('../../../server/api/v1/collection/index.get')]
  ] as const)('%s：默认透传错误，仅显式 Mock 返回演示数据', async (name, load) => {
    const { default: handler } = await load()
    const event = { method: name === '收藏检查' ? 'POST' : 'GET' } as H3Event
    await expect(handler(event)).rejects.toMatchObject({ statusCode: 503, message: '接口维护中' })
    mock = true
    await expect(handler(event)).resolves.toMatchObject({ code: 200 })
    expect(upstream).toHaveBeenCalledOnce()
  })

  it('没有强制配置时，真实登录失败不签发演示令牌', async () => {
    vi.stubGlobal('readBody', async () => ({ username: 'test', password: 'test' }))
    const { default: login } = await import('../../../server/api/v1/auth/loginByUsername.post')
    await expect(login({ method: 'POST' } as H3Event)).rejects.toMatchObject({ statusCode: 503 })
  })
})
