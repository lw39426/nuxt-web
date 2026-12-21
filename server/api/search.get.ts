import {
  SEARCH_ERROR_MESSAGE,
  type SiteSearchData,
  type SiteSearchItem,
  type SiteSearchResponse,
  type SiteSearchTab
} from '#shared/siteSearch'
import { getProductCode } from '../utils/product'

type BackendSearchItem =
  | SiteSearchItem
  | (Omit<SiteSearchItem, 'code' | 'entry_type'> & {
      entry_type: 'product'
      product_code: string
      code?: string
    })

type BackendSearchTab = Omit<SiteSearchTab, 'items'> & { items: BackendSearchItem[] }
type BackendSearchResponse = Omit<SiteSearchResponse, 'data'> & {
  data: (Omit<SiteSearchData, 'tabs'> & { tabs: BackendSearchTab[] }) | null
}

function normalizeSearchItem(item: BackendSearchItem): SiteSearchItem {
  if (!('product_code' in item)) return item

  const { product_code, ...card } = item
  return { ...card, code: getProductCode({ product_code, code: card.code }) }
}

export default defineEventHandler(async (event): Promise<SiteSearchResponse> => {
  const config = useRuntimeConfig(event)

  try {
    const url = config.apiSearchUrl || new URL('/api/search', config.apiSecretBase).href
    const upstream = await $fetch.raw<BackendSearchResponse>(url, {
      query: getQuery(event),
      timeout: config.apiTimeout,
      retry: 0,
      ignoreResponseError: true,
      headers: { Accept: 'application/json' }
    })
    if (upstream.status === 200 && upstream._data) {
      const { data, ...response } = upstream._data
      if (!data) return { ...response, data }

      const tabs = data.tabs.map((tab) => ({
        ...tab,
        items: tab.items.map(normalizeSearchItem)
      }))
      return { ...response, data: { ...data, tabs } }
    }
  } catch {
    // A connection failure uses the same response contract as an upstream search error.
  }

  setResponseStatus(event, 500)
  return { code: 500, message: SEARCH_ERROR_MESSAGE, msg: SEARCH_ERROR_MESSAGE, data: null }
})
