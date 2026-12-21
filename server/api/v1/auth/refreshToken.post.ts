import { buildDemoRefreshResult } from '../../../utils/mockAccountDemo'

/**
 * 刷新 Token 接口
 * POST /api/v1/auth/refreshToken
 * 请求头: Authorization: Bearer <refresh_token>
 * Mock 模式下返回固定演示 Token，非 Mock 环境纯代理
 */
export default defineEventHandler(async (event) => {
  if (!resolveAuthToken(event)) {
    throw createError({ statusCode: 401, statusMessage: '未提供刷新令牌' })
  }

  return await withMockOrProxy<{ access_token: string }>(
    event,
    '/auth/refreshToken',
    buildDemoRefreshResult,
    { body: {} }
  )
})
