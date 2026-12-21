/**
 * 收集/取消收集角色接口（切换）
 * POST /api/v1/collection/toggle
 * 请求体: { character_id: number }
 * Mock 模式由中间件统一拦截
 */
export default defineEventHandler(async (event) => {
  const body = await readBody(event)

  if (!body?.character_id) {
    throw createError({
      statusCode: 400,
      statusMessage: '角色 ID 不能为空'
    })
  }

  return proxyOnly(event, '/collection/toggle', { body })
})
