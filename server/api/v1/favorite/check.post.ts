import { isDemoFavorited } from '../../../utils/mockAccountDemo'

/**
 * 检查是否已收藏接口
 * POST /api/v1/favorite/check
 * 请求体: { item_type: string, item_code: string }
 * 仅显式开启 Mock 时返回演示数据，真实请求失败时透传错误。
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

  return withMockOrProxy(event, '/favorite/check', () => isDemoFavorited(itemType, itemCode), {
    body: { item_type: itemType, item_code: itemCode }
  })
})
