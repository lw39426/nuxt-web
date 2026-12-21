/**
 * 收藏/取消收藏接口（切换）
 * POST /api/v1/favorite/toggle
 * 请求体: { item_type: 'product' | 'article', item_code: string }
 * Mock 模式由中间件统一拦截
 */
export default defineEventHandler(async (event) => {
  const body = await readBody(event)

  const itemType = body?.item_type
  const itemCode = typeof body?.item_code === 'string' ? body.item_code.trim() : ''
  if ((itemType !== 'product' && itemType !== 'article') || !itemCode) {
    throw createError({
      statusCode: 400,
      message: '收藏类型或业务码无效'
    })
  }

  return proxyOnly(event, '/favorite/toggle', {
    body: { item_type: itemType, item_code: itemCode }
  })
})
