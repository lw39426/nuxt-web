import { countDemoFavorites } from '../../../utils/mockAccountDemo'

/**
 * 获取收藏数量接口
 * GET /api/v1/favorite/count
 * 仅显式开启 Mock 时返回演示数据，真实请求失败时透传错误。
 */
export default defineEventHandler((event) => {
  return withMockOrProxy(event, '/favorite/count', () =>
    countDemoFavorites(getQuery(event).item_type)
  )
})
