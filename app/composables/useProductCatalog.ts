import { computed, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import type {
  ProductBrand,
  ProductCatalogFilters,
  ProductCategory,
  ProductFilterKey,
  ProductSeriesGroup
} from '~/types/product'
import { useBrandApi } from '~/composables/api/brand'
import { useCategoryApi } from '~/composables/api/category'
import {
  applyProductFilters,
  buildActiveFilterTags,
  buildProductFilterGroups,
  countActiveFilters,
  countSeriesProducts,
  createEmptyProductFilters
} from '~/utils/productFilters'

const CATEGORY_PAGE_SIZE = 100
const FILTER_QUERY_PARAMS = ['category', 'type', 'era', 'tag', 'brand'] as const

type QueryRecord = Record<string, unknown>

/** 旧链接可能有逗号分隔或重复参数，取第一个非空选项。 */
function parseFilterValue(value: unknown): string | null {
  for (const item of Array.isArray(value) ? value : [value]) {
    if (typeof item !== 'string') continue
    const first = item
      .split(',')
      .map((option) => option.trim())
      .find(Boolean)
    if (first) return first
  }
  return null
}

function parseCategoryId(value: unknown): number | null {
  const raw = Array.isArray(value) ? value[0] : value
  if (raw == null || raw === '') return null
  const id = Number(raw)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

/** 从 URL 恢复各维度筛选，品牌值为 code 而非名称。 */
function parseFilters(query: QueryRecord): ProductCatalogFilters {
  return {
    character_type: parseFilterValue(query.type),
    era: parseFilterValue(query.era),
    tag: parseFilterValue(query.tag),
    brand: parseFilterValue(query.brand)
  }
}

function sameFilters(a: ProductCatalogFilters, b: ProductCatalogFilters): boolean {
  return (
    a.character_type === b.character_type &&
    a.era === b.era &&
    a.tag === b.tag &&
    a.brand === b.brand
  )
}

/** 组合商品目录、真实品牌选项与 URL 驱动的前端筛选状态。 */
export async function useProductCatalog() {
  const route = useRoute()
  const router = useRouter()
  // 客户端标记；happy-dom 等测试环境未注入 import.meta.client 时回退到 window 判断
  const isClient = import.meta.client || typeof window !== 'undefined'
  const toast = isClient ? useToast() : null
  const { getProductCatalog, getProducts } = useCategoryApi()
  const { getEnabledBrands } = useBrandApi()

  const selectedCategoryId = ref<number | null>(parseCategoryId(route.query.category))
  const selectedFilters = shallowRef(parseFilters(route.query))
  const categoryCache = reactive(new Map<number, ProductSeriesGroup>())
  const categoryLoading = ref(false)
  let categoryRequestId = 0

  onMounted(() => {
    const id = selectedCategoryId.value
    if (id != null) void loadCategory(id)
    syncFilterQuery()
  })

  const {
    data: brandData,
    error: brandError,
    status: brandStatus,
    refresh: refreshBrands
  } = useAsyncData(
    computed(() => `product-brands:${selectedCategoryId.value ?? 'all'}`),
    async () => {
      const categoryId = selectedCategoryId.value
      return { categoryId, brands: await getEnabledBrands(categoryId ?? undefined) }
    },
    { lazy: true }
  )

  const { data: catalogData, error: catalogError } = await useAsyncData(
    'product-catalog',
    () => getProductCatalog(),
    {
      default: () => ({ categories: [] as ProductCategory[], series: [] as ProductSeriesGroup[] })
    }
  )

  // Nuxt 切换键时可能暂时沿用旧数据，品牌候选项只展示当前分类的响应。
  const currentBrandData = computed(() =>
    brandData.value?.categoryId === selectedCategoryId.value ? brandData.value : undefined
  )
  const brands = computed<ProductBrand[]>(() => currentBrandData.value?.brands || [])
  const brandsLoading = computed(
    () => brandStatus.value === 'idle' || brandStatus.value === 'pending'
  )
  const brandsError = computed(() => (brandError.value ? '品牌加载失败，请重试' : ''))
  const categories = computed<ProductCategory[]>(() => catalogData.value?.categories || [])
  const allSeries = computed<ProductSeriesGroup[]>(() => catalogData.value?.series || [])
  const allProducts = computed(() => allSeries.value.flatMap((series) => series.products))

  if (
    selectedCategoryId.value != null &&
    !categories.value.some((category) => category.id === selectedCategoryId.value)
  ) {
    selectedCategoryId.value = null
  }

  const activeSeries = computed<ProductSeriesGroup[]>(() => {
    const id = selectedCategoryId.value
    if (id == null) return allSeries.value
    const cached = categoryCache.get(id)
    if (cached) return [cached]
    return allSeries.value.filter((series) => series.categoryId === id)
  })

  const filterGroups = computed(() => buildProductFilterGroups(allProducts.value, brands.value))
  const series = computed(() => applyProductFilters(activeSeries.value, selectedFilters.value))
  const activeFilterTags = computed(() =>
    buildActiveFilterTags(selectedFilters.value, brands.value)
  )
  const activeFilterCount = computed(() => countActiveFilters(selectedFilters.value))
  const filteredCharacterCount = computed(() => countSeriesProducts(series.value))
  const totalCharacters = computed(() =>
    allSeries.value.reduce((sum, item) => sum + (item.total || item.products.length), 0)
  )
  const hasActiveFilters = computed(() => activeFilterCount.value > 0)
  const hasCategoryFilter = computed(() => selectedCategoryId.value != null)

  /** 重试当前分类范围的品牌请求。 */
  function retryBrands() {
    if (brandStatus.value !== 'pending') void refreshBrands()
  }

  async function fetchCategorySeries(id: number): Promise<ProductSeriesGroup> {
    const first = await getProducts(id, { page: 1, pageSize: CATEGORY_PAGE_SIZE })
    const pagination = first.pagination
    const pageSize = Number(pagination?.pageSize) || CATEGORY_PAGE_SIZE
    const total = Number(pagination?.total) || 0
    const pages = Math.max(
      1,
      Number(pagination?.pages) || (total > 0 ? Math.ceil(total / pageSize) : 1)
    )
    const rest =
      pages > 1
        ? await Promise.all(
            Array.from({ length: pages - 1 }, (_, index) =>
              getProducts(id, { page: index + 2, pageSize: CATEGORY_PAGE_SIZE })
            )
          )
        : []

    const seen = new Set<string>()
    const products = [first, ...rest]
      .flatMap((response) => (Array.isArray(response.products) ? response.products : []))
      .filter((product) => {
        if (!product.code || seen.has(product.code)) return false
        seen.add(product.code)
        return true
      })

    const category = categories.value.find((item) => item.id === id)

    return {
      categoryId: id,
      category: category?.name || first.category_name || '',
      categoryImage: category?.image || '',
      products,
      total: first.pagination?.total ?? products.length
    }
  }

  async function loadCategory(id: number) {
    if (categoryCache.has(id)) return
    const requestId = ++categoryRequestId
    categoryLoading.value = true
    try {
      const item = await fetchCategorySeries(id)
      categoryCache.set(id, item)
    } catch {
      if (isClient) {
        toast?.add({
          id: 'product-category-error',
          title: '加载失败',
          description: '分类角色加载失败，请稍后重试',
          color: 'error'
        })
      }
    } finally {
      if (requestId === categoryRequestId) categoryLoading.value = false
    }
  }

  function selectCategory(id: number | null) {
    selectedCategoryId.value = id
    categoryRequestId++
    categoryLoading.value = false
    if (id != null) void loadCategory(id)
  }

  /** 同一维度替换选项，再点当前选项时取消。 */
  function toggleFilter(key: ProductFilterKey, option: string) {
    selectedFilters.value = {
      ...selectedFilters.value,
      [key]: selectedFilters.value[key] === option ? null : option
    }
  }

  /** 重置品牌及其他属性筛选，保留已选分类。 */
  function clearFilters() {
    selectedFilters.value = createEmptyProductFilters()
  }

  function showAllCategories() {
    selectCategory(null)
  }

  function syncFilterQuery() {
    if (!isClient) return
    const { character_type: type, era, tag, brand } = selectedFilters.value
    const category = selectedCategoryId.value
    const next = { category: category == null ? null : String(category), type, era, tag, brand }
    if (FILTER_QUERY_PARAMS.every((key) => route.query[key] === (next[key] ?? undefined))) return

    const query = Object.fromEntries(
      Object.entries({ ...route.query, ...next }).filter(
        ([key, value]) => value !== null || !Object.hasOwn(next, key)
      )
    )
    void router.replace({ query })
  }

  watch([selectedCategoryId, selectedFilters], syncFilterQuery)

  watch(
    () => route.query,
    (query) => {
      const nextCategoryId = parseCategoryId(query.category)
      const nextFilters = parseFilters(query)
      const categoryChanged = nextCategoryId !== selectedCategoryId.value
      if (categoryChanged) {
        selectedCategoryId.value = nextCategoryId
        if (nextCategoryId != null) void loadCategory(nextCategoryId)
      }
      if (!sameFilters(nextFilters, selectedFilters.value)) {
        selectedFilters.value = nextFilters
      } else if (!categoryChanged) {
        syncFilterQuery()
      }
    }
  )

  watch(
    [currentBrandData, brandStatus, () => selectedFilters.value.brand],
    ([data, status, selectedBrand]) => {
      if (data?.categoryId == null || status !== 'success' || !selectedBrand) return
      if (!data.brands.some((brand) => brand.code === selectedBrand))
        toggleFilter('brand', selectedBrand)
    },
    { immediate: true }
  )

  if (isClient) {
    watch(
      catalogError,
      (error) => {
        if (!error) return
        toast?.add({
          id: 'product-catalog-error',
          title: '加载失败',
          description: '角色数据加载失败，请刷新页面重试',
          color: 'error'
        })
      },
      { immediate: true }
    )
  }

  return {
    categories,
    selectedCategoryId,
    selectedFilters,
    filterGroups,
    series,
    activeFilterTags,
    activeFilterCount,
    filteredCharacterCount,
    totalCharacters,
    categoryLoading,
    brandsLoading,
    brandsError,
    hasActiveFilters,
    hasCategoryFilter,
    retryBrands,
    selectCategory,
    toggleFilter,
    clearFilters,
    showAllCategories
  }
}
