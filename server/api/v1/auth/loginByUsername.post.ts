import { buildDemoLoginResult } from '../../../utils/mockAccountDemo'

/**
 * 用户名密码登录接口
 * POST /api/v1/auth/loginByUsername
 * 请求体: { username: string, password: string }
 * Mock 模式下任意账号密码都会登录到固定演示账号；
 * 非 Mock 环境走纯代理，不伪造登录结果
 */
export default defineEventHandler(async (event) => {
  const body = await readBody(event)

  if (!body?.username || !body?.password) {
    throw createError({ statusCode: 400, statusMessage: '用户名和密码不能为空' })
  }

  return await withMockOrProxy<Record<string, any>>(
    event,
    '/auth/loginByUsername',
    buildDemoLoginResult,
    { body }
  )
})
