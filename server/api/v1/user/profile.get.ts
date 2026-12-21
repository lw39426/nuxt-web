import { getDemoProfile } from '../../../utils/mockAccountDemo'

/**
 * 获取个人资料摘要接口
 * GET /api/v1/user/profile
 * 仅显式开启 Mock 时返回演示数据，真实请求失败时透传错误。
 */
export default defineEventHandler((event) =>
  withMockOrProxy(event, '/user/profile', () => getDemoProfile())
)
