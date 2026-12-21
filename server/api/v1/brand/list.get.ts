import { getMockBrands } from '../../../utils/mockStoreData'

/**
 * 获取启用品牌列表
 * GET /api/v1/brand/list
 * 查询参数: status, page, pageSize
 * 优先代理 Flask，失败时降级为 Mock 数据
 */
export default defineEventHandler((event) => {
  const query = getQuery(event)
  const page = Math.max(1, Number(query.page) || 1)
  const pageSize = Math.max(1, Number(query.pageSize) || 50)

  /** 构造品牌 Mock 数据：按 page/pageSize 内存分页，保持与后端一致的分页契约 */
  const buildMock = () => {
    const all = getMockBrands()
    const start = (page - 1) * pageSize
    return {
      list: all.slice(start, start + pageSize),
      pagination: { page, pageSize }
    }
  }

  return withMockFallback(event, '/brand/list', buildMock)
})
