import { getDemoOrder } from '../../../utils/mockAccountDemo'

/**
 * 获取订单详情接口
 * GET /api/v1/orders/:id
 * 仅显式开启 Mock 时返回演示数据，真实请求失败时透传错误。
 */
export default defineEventHandler((event) => {
  const id = getRouterParam(event, 'id') || ''
  return withMockOrProxy(event, `/orders/${id}`, () => getDemoOrder(id))
})
