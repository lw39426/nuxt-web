import { getDemoFavorites, toPositiveInt } from '../../../utils/mockAccountDemo'

/**
 * 获取收藏列表接口
 * GET /api/v1/favorite/list
 * 查询参数: page, pageSize, type
 * 仅显式开启 Mock 时返回演示数据，真实请求失败时透传错误。
 */
export default defineEventHandler((event) => {
  const query = getQuery(event)
  const page = toPositiveInt(query.page, 1)
  const pageSize = Math.min(toPositiveInt(query.pageSize, 10), 50)

  return withMockOrProxy(event, '/favorite/list', () =>
    getDemoFavorites(query.type, page, pageSize)
  )
})
