import { getMockProductList } from '../../../server/utils/mockStoreData'
import { getMockArticles } from '../../../server/utils/mockArticles'
import {
  countDemoFavorites,
  getDemoFavorites,
  DEMO_USER_ID
} from '../../../server/utils/mockAccountDemo'
import { createError, defineEventHandler, type H3Event } from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'

describe('Nuxt 收藏接口', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('演示收藏引用现有角色与文章，详情无主键并按类型分页', () => {
    const products = getDemoFavorites('product', 1, 2)
    expect(products).toMatchObject({ total: 4, pages: 2, page: 1, pageSize: 2 })
    expect(countDemoFavorites('article').total).toBe(2)
    for (const item of getDemoFavorites().favorites) {
      expect(item.user_id).toBe(DEMO_USER_ID)
      expect(item.item_detail).not.toHaveProperty('id')
      if (item.item_type === 'product') {
        const product = getMockProductList().find((p) => p.code === item.item_code)
        expect(product?.name).toBe(item.item_title)
        expect(item.item_detail.product_code).toBe(item.item_code)
        expect(item.id).not.toBe(product?.id)
      } else {
        const article = getMockArticles().articles.find((a) => a.code === item.item_code)
        expect(article?.title).toBe(item.item_title)
        expect(item.item_detail.code).toBe(item.item_code)
      }
    }
  })

  it('按业务码查询演示收藏，真实写操作校验并透传', async () => {
    const readBody = vi.fn()
    const mockResponse = async (_event: H3Event, _path: string, mock: () => unknown) => ({
      data: await mock()
    })
    vi.stubGlobal('defineEventHandler', defineEventHandler)
    vi.stubGlobal('createError', createError)
    vi.stubGlobal('readBody', readBody)
    vi.stubGlobal('getQuery', () => ({ type: 'product' }))
    const proxy = vi.fn()
    vi.stubGlobal('proxyOnly', proxy)
    vi.stubGlobal('withMockOrProxy', mockResponse)

    const { default: toggle } = await import('../../../server/api/v1/favorite/toggle.post')
    const { default: check } = await import('../../../server/api/v1/favorite/check.post')
    const { default: list } = await import('../../../server/api/v1/favorite/list.get')
    const { default: remove } = await import('../../../server/api/v1/favorite/remove.post')
    const event = {} as H3Event

    readBody.mockResolvedValue({ item_type: 'product', item_id: 101 })
    await expect(toggle(event)).rejects.toMatchObject({ statusCode: 400 })

    const response = await list(event)
    const record = response.data.favorites[0]!
    readBody.mockResolvedValue({ item_type: 'product', item_code: record.item_code })
    await expect(check(event)).resolves.toEqual({
      data: { is_favorited: true, item_type: 'product', item_code: record.item_code }
    })
    await toggle(event)
    expect(proxy).toHaveBeenCalledWith(event, '/favorite/toggle', {
      body: { item_type: 'product', item_code: record.item_code }
    })
    readBody.mockResolvedValue({ favorite_ids: [record.id] })
    await remove(event)
    expect(proxy).toHaveBeenCalledWith(event, '/favorite/remove', {
      body: { favorite_ids: [record.id] }
    })
  })
})
