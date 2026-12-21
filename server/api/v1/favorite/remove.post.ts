/**
 * 移除收藏接口
 * POST /api/v1/favorite/remove
 * 请求体: { favorite_ids: number[] }
 * Mock 模式由中间件统一拦截
 */
export default defineEventHandler(async (event) => {
  const body = await readBody(event)

  const favoriteIds: unknown = body?.favorite_ids
  if (
    !Array.isArray(favoriteIds) ||
    !favoriteIds.length ||
    !favoriteIds.every((id) => Number.isSafeInteger(id) && id > 0)
  ) {
    throw createError({
      statusCode: 400,
      message: '收藏记录 ID 列表无效'
    })
  }

  return proxyOnly(event, '/favorite/remove', { body: { favorite_ids: favoriteIds } })
})
