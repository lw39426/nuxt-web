import { getDefaultDemoAddress } from '../../../../utils/mockAccountDemo'

/**
 * 获取默认地址接口
 * GET /api/v1/user/addresses/default
 * 仅显式开启 Mock 时返回演示数据，真实请求失败时透传错误。
 */
export default defineEventHandler((event) =>
  withMockOrProxy(event, '/user/addresses/default', () => getDefaultDemoAddress())
)
