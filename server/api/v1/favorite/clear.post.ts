/**
 * 清空收藏接口
 * POST /api/v1/favorite/clear
 * 请求体: { item_type?: string }
 * Mock 模式由中间件统一拦截
 */
export default defineEventHandler(async (event) => {
  const body = await readBody(event).catch(() => ({}))
  return proxyOnly(event, '/favorite/clear', { body: body ?? {} })
})
