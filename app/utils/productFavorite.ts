import type { Product } from '~/types/product'

/** 只按来源判断，后端明确返回的 prd_数字 也是有效业务码。 */
export function getProductFavoriteCode(product?: Pick<Product, 'code' | 'codeIsDerived'> | null) {
  return product?.codeIsDerived ? '' : product?.code?.trim() || ''
}
