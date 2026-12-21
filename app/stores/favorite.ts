import { useUiStore } from '~/stores/ui'
import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import type { FavoriteItemType } from '~/composables/api/favorite'
import { useFavoriteApi } from '~/composables/api/favorite'
import { useAuthStore } from '~/stores/auth'

/** 缓存新鲜期：期内重复进入列表/详情页不再发任何收藏查询请求 */
const STALE_MS = 5 * 60 * 1000

/**
 * 收藏状态全局缓存（Pinia 唯一数据源）
 *
 * 解决的问题：ProductCard 每张卡片各自调 /favorite/check，一页 20 张卡片
 * 并发 20 次查询触发后端限流。
 *
 * 设计要点：
 * 1. 首次调用 ensureLoaded 分页拉取 GET /favorite/list，装入 Set；
 *    此后所有卡片的收藏态都是 Set.has() 的内存读取（0 请求）。
 * 2. 多个卡片同时触发时共享同一次拉取。
 * 3. 新鲜期（TTL 5 分钟）+ 置脏：跨页返回自动命中缓存，过期则静默重拉。
 * 4. 乐观更新：toggle 先改本地 Set，UI 立即反馈；成功后以后端返回回正，
 *    失败回滚并置脏。
 * 5. 未登录 / 401：按"空收藏"的合法加载态处理（同样写 loadedAt），
 *    避免未登录用户每次进页面都重复打接口。
 * 6. SSR 安全：服务端直接跳过加载（保持未收藏渲染），仅客户端缓存。
 */
export const useFavoriteStore = defineStore('favorite', () => {
  // ---------- state ----------
  const productCodes = ref(new Set<string>())
  const articleCodes = ref(new Set<string>())
  /** 上次成功加载时间戳，0 = 无有效缓存（失败/置脏后等待重拉） */
  const loadedAt = ref(0)
  /** 并发去重锁：进行中的全量拉取 Promise（非响应式，避免多余依赖追踪） */
  let fetchPromise: Promise<void> | null = null
  const authStore = useAuthStore()

  const codesOf = (itemType: FavoriteItemType) =>
    itemType === 'product' ? productCodes : articleCodes

  // ---------- getters ----------
  /** 收藏态读取：纯内存 Set 匹配，0 网络请求。列表页每张卡片都调用它 */
  const has = (itemType: FavoriteItemType, itemCode: string) =>
    codesOf(itemType).value.has(itemCode.trim())

  // ---------- actions ----------
  const isStale = () => Date.now() - loadedAt.value > STALE_MS

  function reset() {
    productCodes.value = new Set()
    articleCodes.value = new Set()
    loadedAt.value = 0
  }

  /**
   * 确保收藏数据已加载。所有包含收藏按钮的页面/卡片挂载时调用。
   * - 新鲜期内调用：直接返回（0 请求）
   * - 过期/置脏/首次：分页拉取全部收藏
   * - 并发调用：共享同一个 Promise
   */
  async function ensureLoaded(force = false): Promise<void> {
    if (import.meta.server) return

    const session = authStore.sessionVersion
    if (!authStore.isAuthenticated) {
      // 未登录：空态也算一次"合法加载"，避免反复打接口
      reset()
      loadedAt.value = Date.now()
      return
    }
    if (!force && loadedAt.value !== 0 && !isStale()) return
    if (fetchPromise) return fetchPromise

    const { listPages } = useFavoriteApi()
    fetchPromise = (async () => {
      const products = new Set<string>()
      const articles = new Set<string>()
      for await (const records of listPages({ suppressErrorToast: true })) {
        if (session !== authStore.sessionVersion) return
        for (const fav of records) {
          if (!fav.item_code) continue
          const codes = fav.item_type === 'product' ? products : articles
          codes.add(fav.item_code.trim())
        }
      }
      if (session !== authStore.sessionVersion) return
      productCodes.value = products
      articleCodes.value = articles
      loadedAt.value = Date.now()
    })()
      .catch((e: { code?: number; message?: string }) => {
        if (session !== authStore.sessionVersion) return
        if (e?.code === 401) {
          // 静默刷新也失败（登录已失效）：按未登录空态处理，不反复重试
          reset()
          loadedAt.value = Date.now()
        }
        // 其他失败：loadedAt 保持 0，下次进入页面自动重试（不阻塞商品渲染）
        throw e
      })
      .finally(() => {
        if (session === authStore.sessionVersion) fetchPromise = null
      })

    return fetchPromise
  }

  if (import.meta.client) {
    watch(
      () => authStore.sessionVersion,
      () => {
        fetchPromise = null
        reset()
        // 弹窗登录不会重新挂载商品卡片，主动同步当前页面。
        if (authStore.isAuthenticated) void ensureLoaded().catch(() => {})
      },
      { flush: 'sync' }
    )
  }

  /**
   * 收藏 / 取消收藏（乐观更新）：
   * 1. 先改本地 Set —— 心形立即反馈，无需等待网络
   * 2. 请求成功后以后端返回回正（防止并发/幂等错位）
   * 3. 失败回滚 + 置脏，下次进入页面强制重拉，本地状态不会长期漂移
   */
  async function toggle(itemType: FavoriteItemType, code: string): Promise<boolean | undefined> {
    const itemCode = code.trim()
    if (!itemCode) return
    const ui = useUiStore()
    if (ui.blockMockWrite()) return
    if (!authStore.isAuthenticated) {
      ui.openAuthModal('login')
      return
    }
    const session = authStore.sessionVersion
    const target = codesOf(itemType)
    const next = !target.value.has(itemCode)
    if (next) target.value.add(itemCode)
    else target.value.delete(itemCode)

    try {
      const res = await useFavoriteApi().toggle({ item_type: itemType, item_code: itemCode })
      if (session !== authStore.sessionVersion) return
      const serverNext = !!res?.is_favorited
      if (serverNext) target.value.add(itemCode)
      else target.value.delete(itemCode)
      return serverNext
    } catch (e) {
      if (session !== authStore.sessionVersion) return
      // 回滚乐观状态
      if (next) target.value.delete(itemCode)
      else target.value.add(itemCode)
      // 失败后本地缓存已不可信，下次 ensureLoaded 强制重拉
      loadedAt.value = 0
      throw e
    }
  }

  /** 其他页面直接调 remove 接口取消收藏时，同步本地缓存 */
  function markRemoved(itemType: FavoriteItemType, itemCode: string) {
    codesOf(itemType).value.delete(itemCode.trim())
  }

  /** 置脏：标记缓存过期，下次 ensureLoaded 强制重拉（跨端同步等场景） */
  function invalidate() {
    loadedAt.value = 0
  }

  return {
    // state
    productCodes,
    articleCodes,
    loadedAt,
    // getters
    has,
    // actions
    ensureLoaded,
    toggle,
    markRemoved,
    invalidate
  }
})
