import { getMockBrandCode, getMockBrands } from '../../../../utils/mockStoreData'

/**
 * 获取指定分类下的品牌列表
 * GET /api/v1/brand/by-category/:id
 * 查询参数: page, pageSize
 * 优先代理 Flask，失败时降级为 Mock 数据
 */
export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  const query = getQuery(event)
  const page = Math.max(1, Number(query.page) || 1)
  const pageSize = Math.max(1, Number(query.pageSize) || 50)

  /** 构造分类品牌 Mock：分类 id 对应唯一品牌 code，保证与商品 brand.code 一致 */
  const buildMock = () => {
    const code = Number.isFinite(id) ? getMockBrandCode(id) : ''
    const all = getMockBrands().filter((brand) => brand.code === code)
    const start = (page - 1) * pageSize
    return {
      list: all.slice(start, start + pageSize),
      pagination: { page, pageSize }
    }
  }

  return withMockFallback(event, `/brand/by-category/${id}`, buildMock)
})
