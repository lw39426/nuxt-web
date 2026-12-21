/** 收藏类型 */
export type FavoriteItemType = 'product' | 'article'

/** 收藏操作请求体 */
export interface FavoritePayload {
  item_type: FavoriteItemType
  item_code: string
}

export interface FavoriteStatus extends FavoritePayload {
  is_favorited: boolean
}

interface FavoriteRecord {
  user_id: number
  id: number
  item_code: string
  item_title: string
  item_image: string
  item_description: string
  created_at: string
}

export type FavoriteItem = FavoriteRecord &
  (
    | {
        item_type: 'product'
        item_detail: {
          product_code: string
          name: string
          price: number
          sale_price: number | null
        } | null
      }
    | { item_type: 'article'; item_detail: { code: string } | null }
  )

/** 收藏列表查询参数 */
export interface FavoriteListParams {
  page?: number
  pageSize?: number
  type?: FavoriteItemType
}

/**
 * 收藏模块 API 封装
 * 前缀: /favorite
 * 需要鉴权
 */
export function useFavoriteApi() {
  const { get, post } = useApi()

  /**
   * 收藏 / 取消收藏（切换）
   * POST /favorite/toggle
   */
  async function toggle(payload: FavoritePayload) {
    return await post<FavoriteStatus>('/favorite/toggle', payload)
  }

  /**
   * 检查是否已收藏
   * POST /favorite/check
   */
  async function check(payload: FavoritePayload) {
    return await post<FavoriteStatus>('/favorite/check', payload)
  }

  /**
   * 获取收藏列表
   * GET /favorite/list
   * options.suppressErrorToast: 后台静默同步场景传 true，失败不弹全局错误提示
   */
  async function list(params?: FavoriteListParams, options?: { suppressErrorToast?: boolean }) {
    return await get<{
      favorites: FavoriteItem[]
      page: number
      pageSize: number
      total: number
      pages: number
    }>('/favorite/list', params, options)
  }

  /** 列表和收藏图标共享分页规则，调用方可在账号变化时提前退出。 */
  async function* listPages(options?: { suppressErrorToast?: boolean }) {
    let pages = 1
    for (let page = 1; page <= pages; page++) {
      const data = await list({ page, pageSize: 50 }, options)
      pages = data.pages
      yield data.favorites
    }
  }

  /**
   * 获取收藏数量
   * GET /favorite/count
   */
  async function count(itemType?: FavoriteItemType) {
    return await get<{ total: number; article: number; product: number }>(
      '/favorite/count',
      itemType ? { item_type: itemType } : undefined
    )
  }

  /**
   * 移除收藏
   * POST /favorite/remove
   */
  async function remove(payload: { favorite_ids: number[] }) {
    return await post<{ removed_count: number }>('/favorite/remove', payload)
  }

  /**
   * 清空收藏
   * POST /favorite/clear
   */
  async function clear(itemType?: FavoriteItemType) {
    return await post<{ removed_count: number; item_type: FavoriteItemType | null }>(
      '/favorite/clear',
      itemType ? { item_type: itemType } : {}
    )
  }

  return { toggle, check, list, listPages, count, remove, clear }
}
