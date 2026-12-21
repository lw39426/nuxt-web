import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useRuntimeConfig, cookieStore } from 'tests/test-utils/nuxt-imports-stub'
import { useApi } from '~/composables/useApi'
import { useAuthStore } from '~/stores/auth'
import { useFavoriteStore } from '~/stores/favorite'

const client = vi.fn()
const refresh = vi.fn()
const page = (code: string) => ({
  code: 200,
  data: { pages: 1, favorites: [{ item_type: 'product', item_code: code }] }
})

function login(id: number) {
  useAuthStore().setAuth({
    token: 'token-' + id,
    refreshToken: 'refresh-' + id,
    user: { id, username: 'user-' + id }
  })
}

function pending() {
  let resolve!: (result: unknown) => void
  const promise = new Promise((done) => {
    resolve = done
  })
  return { promise, resolve }
}

beforeEach(() => {
  setActivePinia(createPinia())
  cookieStore.clear()
  client.mockReset()
  refresh.mockReset()
  const config = useRuntimeConfig()
  config.public.useMock = false
  useRuntimeConfig.mockReturnValue(config)
  vi.stubGlobal('useApi', useApi)
  vi.stubGlobal('$fetch', Object.assign(refresh, { create: () => client }))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it('缺少业务码时不发起收藏请求，也不修改收藏状态', async () => {
  login(1)
  const store = useFavoriteStore()
  await store.toggle('product', '  ')
  expect(client).not.toHaveBeenCalled()
  expect(store.productCodes.size).toBe(0)
})

it('原页登录自动同步，更新头像、刷新令牌不重拉，退出立即清空', async () => {
  const store = useFavoriteStore()
  await store.ensureLoaded()
  client.mockResolvedValueOnce(page('A'))
  login(1)
  expect(client).toHaveBeenCalledOnce()
  await store.ensureLoaded()
  expect(store.has('product', 'A')).toBe(true)
  const auth = useAuthStore()
  auth.setAuth({ user: { ...auth.user!, avatar: 'new.png' } })
  auth.setAuth({ token: 'renewed', refreshToken: 'refresh-1', user: null })
  expect(client).toHaveBeenCalledOnce()
  expect(store.has('product', 'A')).toBe(true)
  auth.clearAuth()
  expect(store.productCodes.size).toBe(0)
})

it('换号不复用旧账号请求，旧请求完成也不能释放新账号的锁', async () => {
  const store = useFavoriteStore()
  const a = pending()
  const b = pending()
  client.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise)
  login(1)
  const old = store.ensureLoaded()
  login(2)
  expect(client).toHaveBeenCalledTimes(2)
  a.resolve(page('A'))
  await old
  expect(store.productCodes.size).toBe(0)
  const current = store.ensureLoaded()
  expect(client).toHaveBeenCalledTimes(2)
  b.resolve(page('B'))
  await current
  expect([...store.productCodes]).toEqual(['B'])
})

it('退出后重新登录同一账号，旧收藏操作迟到不能改写新会话', async () => {
  const store = useFavoriteStore()
  const action = pending()
  client
    .mockResolvedValueOnce(page('A'))
    .mockReturnValueOnce(action.promise)
    .mockResolvedValueOnce(page('B'))
  login(1)
  await store.ensureLoaded()
  const old = store.toggle('product', 'X')
  useAuthStore().clearAuth()
  login(1)
  await store.ensureLoaded()
  action.resolve({ code: 200, data: { is_favorited: true } })
  await old
  expect([...store.productCodes]).toEqual(['B'])
})

it.each([true, false])('旧账号刷新完成后不能覆盖或退出新账号，刷新成功=%s', async (success) => {
  const store = useFavoriteStore()
  const stale = pending()
  client.mockRejectedValueOnce({ status: 401 }).mockResolvedValueOnce(page('B'))
  refresh.mockReturnValueOnce(stale.promise)
  login(1)
  const old = store.ensureLoaded()
  await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce())
  login(2)
  await store.ensureLoaded()
  stale.resolve(success ? { code: 200, data: { access_token: 'old' } } : { code: 401 })
  await old
  expect(useAuthStore().token).toBe('token-2')
  expect([...store.productCodes]).toEqual(['B'])
  expect(client).toHaveBeenCalledTimes(2)
})
