/**
 * 获取购物车列表接口
 * GET /api/v1/cart/list
 * 仅显式开启 Mock 时返回演示数据，真实请求失败时透传错误。
 */
export default defineEventHandler((event) =>
  withMockOrProxy(event, '/cart/list', () => ({
    items: [],
    total_price: 0
  }))
)
