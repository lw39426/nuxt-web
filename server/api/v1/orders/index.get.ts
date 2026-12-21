import { getDemoOrders, toPositiveInt } from '../../../utils/mockAccountDemo'

/**
 * 获取订单列表接口
 * GET /api/v1/orders
 * 查询参数: page, pageSize, status
 * 仅显式开启 Mock 时返回演示数据，真实请求失败时透传错误。
 */
export default defineEventHandler((event) => {
  const query = getQuery(event)
  const page = toPositiveInt(query.page, 1)
  const pageSize = toPositiveInt(query.pageSize, 10)

  return withMockOrProxy(event, '/orders', () =>
    getDemoOrders({ page, pageSize, status: query.status })
  )
})
