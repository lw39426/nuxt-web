import { afterEach, describe, expect, it, vi } from 'vitest'
import { useFavoriteApi } from '~/composables/api/favorite'

describe('收藏客户端', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('读取顶层 pages 并拉取后续页，保留业务码大小写', async () => {
    const get = vi
      .fn()
      .mockResolvedValueOnce({ favorites: [{ item_code: 'CHAR-001' }], pages: 2 })
      .mockResolvedValueOnce({ favorites: [{ item_code: 'article-2' }], pages: 2 })
    vi.stubGlobal('useApi', () => ({ get }))
    const items = []
    for await (const page of useFavoriteApi().listPages()) items.push(...page)
    expect(items.map((item) => item.item_code)).toEqual(['CHAR-001', 'article-2'])
    expect(get.mock.calls.map((call) => call[1].page)).toEqual([1, 2])
  })

  it('列表按 type 筛选，数量和清空按 item_type，移除传收藏记录 ID', async () => {
    const get = vi.fn()
    const post = vi.fn()
    vi.stubGlobal('useApi', () => ({ get, post }))
    const api = useFavoriteApi()
    await api.list({ type: 'product' })
    await api.count('article')
    await api.remove({ favorite_ids: [31, 42] })
    await api.clear('product')
    await api.clear()
    expect(get).toHaveBeenCalledWith('/favorite/list', { type: 'product' }, undefined)
    expect(get).toHaveBeenCalledWith('/favorite/count', { item_type: 'article' })
    expect(post).toHaveBeenCalledWith('/favorite/remove', { favorite_ids: [31, 42] })
    expect(post).toHaveBeenCalledWith('/favorite/clear', { item_type: 'product' })
    expect(post).toHaveBeenCalledWith('/favorite/clear', {})
  })
})
