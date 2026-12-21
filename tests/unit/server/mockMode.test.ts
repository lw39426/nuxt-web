import { createError, defineEventHandler, type H3Event } from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveMockMode } from '../../../shared/mockMode'
import { isMockMode } from '../../../server/utils/bff'

async function setup(url: string, cookie = '1', forced = false) {
  const request = new URL(url, 'http://localhost')
  const setResponseHeader = vi.fn()
  const setCookie = vi.fn()
  const deleteCookie = vi.fn()
  const sendRedirect = vi.fn()
  vi.stubGlobal('defineEventHandler', defineEventHandler)
  vi.stubGlobal('getRequestURL', () => request)
  vi.stubGlobal('getQuery', () => Object.fromEntries(request.searchParams))
  vi.stubGlobal('getCookie', () => cookie)
  vi.stubGlobal('getHeader', () => undefined)
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { useMock: forced } }))
  vi.stubGlobal('setResponseHeader', setResponseHeader)
  vi.stubGlobal('setCookie', setCookie)
  vi.stubGlobal('deleteCookie', deleteCookie)
  vi.stubGlobal('sendRedirect', sendRedirect)
  vi.stubGlobal('createError', createError)
  vi.stubGlobal('isMockMode', isMockMode)
  const { default: guard } = await import('../../../server/middleware/mock-mode')
  const run = (method: string) => guard({ method } as H3Event)
  return { run, setCookie, deleteCookie, sendRedirect, setResponseHeader }
}

describe('Mock 只读模式', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([
    ['POST', '/api/v1/cart/add'],
    ['POST', '/api/v1/cart/add?mock=0'],
    ['DELETE', '/api/v1/user/addresses/1'],
    ['PUT', '/api/v1/user/updateInfo'],
    ['POST', '/api/v1/favorite/toggle'],
    ['POST', '/api/v1/orders/1/pay'],
    ['POST', '/api/chat'],
    ['PATCH', '/api/profile']
  ])('在进入业务接口前阻止 %s %s', async (method, path) => {
    const { run } = await setup(path)
    expect(() => run(method)).toThrow(expect.objectContaining({ statusCode: 403 }))
  })

  it.each([
    ['GET', '/api/v1/orders'],
    ['POST', '/api/v1/favorite/check'],
    ['POST', '/api/v1/auth/loginByUsername'],
    ['POST', '/api/v1/auth/refreshToken']
  ])('允许演示查询和登录 %s %s', async (method, path) => {
    const { run } = await setup(path)
    expect(run(method)).toBeUndefined()
  })

  it('普通模式允许写入，强制模式禁止写入', async () => {
    const normal = await setup('/api/v1/orders', '')
    expect(normal.run('POST')).toBeUndefined()
    const forced = await setup('/api/v1/orders', '', true)
    expect(() => forced.run('POST')).toThrow()
    expect(resolveMockMode(false, false, '1', true)).toBe(false)
    expect(resolveMockMode(false, true, '0', true)).toBe(false)
  })

  it.each(['0', '1'])('切换到 mock=%s 清理登录态并保留其他参数', async (mock) => {
    const { run, setCookie, deleteCookie, sendRedirect, setResponseHeader } = await setup(
      '/products?mock=' + mock + '&page=2',
      mock === '1' ? '' : '1'
    )
    run('GET')
    expect(setResponseHeader).toHaveBeenCalledWith(expect.anything(), 'Cache-Control', 'no-store')
    expect(sendRedirect).toHaveBeenCalledWith(expect.anything(), '/products?page=2', 302)
    for (const key of ['auth_token', 'refresh_token', 'auth_user']) {
      expect(deleteCookie).toHaveBeenCalledWith(expect.anything(), key, { path: '/' })
    }
    if (mock === '1') expect(setCookie).toHaveBeenCalledOnce()
    else expect(deleteCookie).toHaveBeenCalledTimes(4)
  })

  it.each(['1', 'invalid', ''])('同一模式或无效参数 mock=%s 保留登录态', async (value) => {
    const { run, deleteCookie, sendRedirect } = await setup('/profile?mock=' + value)
    run('GET')
    expect(deleteCookie).not.toHaveBeenCalled()
    expect(sendRedirect).not.toHaveBeenCalled()
  })
})
