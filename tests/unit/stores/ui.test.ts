// tests/unit/stores/ui.test.ts
// Pinia setup store 会自动"解包"（unwrap）返回的 ref：
// 访问 s.view 直接拿到值，而不是 s.view.value。
// 参见 https://pinia.vuejs.org/core-concepts/#Setup-Stores
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useRuntimeConfig, useToast } from '#imports'
import { useFavoriteStore } from '~/stores/favorite'
import { useUiStore } from '~/stores/ui'

describe('useUiStore', () => {
  beforeEach(() => {
    // 每个测试用全新的 Pinia 实例，状态天然隔离
    setActivePinia(createPinia())
  })

  it('连续演示操作只显示一条自动消失的只读消息，不触发登录', () => {
    const store = useUiStore()
    const toast = useToast()
    expect(store.blockMockWrite()).toBe(true)
    expect(store.blockMockWrite()).toBe(true)
    expect(toast.add).toHaveBeenCalledOnce()
    expect(toast.add).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'mock-read-only',
        title: expect.stringContaining('仅支持浏览'),
        duration: 3000
      })
    )
    expect(store.authModalOpen).toBe(false)
  })

  it('API 模式按接口记录降级，接口恢复时移除提示', () => {
    const config = useRuntimeConfig()
    vi.mocked(useRuntimeConfig).mockReturnValueOnce({
      ...config,
      public: { ...config.public, useMock: false }
    })
    const store = useUiStore()
    store.recordDataSource('/product/catalog', 'mock')
    store.recordDataSource('/product/catalog', 'mock')
    store.recordDataSource('/brand/list', 'backend')
    expect(store.fallbackPaths).toEqual(['/product/catalog'])
    expect(store.blockMockWrite()).toBe(false)
    expect(useToast().add).not.toHaveBeenCalled()
    store.recordDataSource('/product/catalog', 'backend')
    expect(store.fallbackPaths).toEqual([])
  })

  it('跨页保留布局级降级，忽略已离开页面的迟到响应', () => {
    const config = useRuntimeConfig()
    vi.mocked(useRuntimeConfig).mockReturnValueOnce({
      ...config,
      public: { ...config.public, useMock: false }
    })
    const store = useUiStore()
    const oldPage = store.pageRevision
    store.recordDataSource('/api/v1/site/price-switch', 'mock')
    store.recordDataSource('/api/v1/product/catalog', 'mock')
    store.resetPageSources()
    store.recordDataSource('/api/v1/brand/list', 'mock', oldPage)
    expect(store.fallbackPaths).toEqual(['/api/v1/site/price-switch'])
    store.recordDataSource('/api/v1/site/price-switch', 'backend')
    store.recordDataSource('/api/v1/product/123', 'mock')
    store.recordDataSource('/api/v1/product/123', 'backend', oldPage)
    expect(store.fallbackPaths).toEqual(['/api/v1/product/123'])
  })

  it('收藏入口在乐观更新和登录弹窗之前拦截演示操作', async () => {
    const favorites = useFavoriteStore()
    const ui = useUiStore()
    await expect(favorites.toggle('product', 'test')).resolves.toBeUndefined()
    expect(favorites.has('product', 'test')).toBe(false)
    expect(ui.authModalOpen).toBe(false)
    expect(useToast().add).toHaveBeenCalledOnce()
  })

  it('默认关闭、视图为 login', () => {
    const store = useUiStore()
    expect(store.authModalOpen).toBe(false)
    expect(store.authModalView).toBe('login')
  })

  it('openAuthModal 设置视图并打开', () => {
    const store = useUiStore()
    store.openAuthModal('register')
    expect(store.authModalView).toBe('register')
    expect(store.authModalOpen).toBe(true)
  })

  it('closeAuthModal 关闭弹窗', () => {
    const store = useUiStore()
    store.openAuthModal()
    store.closeAuthModal()
    expect(store.authModalOpen).toBe(false)
  })
})
