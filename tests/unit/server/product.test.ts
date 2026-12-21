import { describe, expect, it } from 'vitest'
import { getProductFavoriteCode } from '~/utils/productFavorite'
import { normalizeProduct, normalizeProductBrand } from '../../../server/utils/product'

describe('normalizeProductBrand', () => {
  it('将字符串品牌归一化为对象', () => {
    expect(normalizeProductBrand('名侦探柯南')).toEqual({
      code: '',
      name: '名侦探柯南',
      logo: ''
    })
  })

  it('保留对象品牌并补齐缺失字段', () => {
    expect(normalizeProductBrand({ code: 'conan', name: '名侦探柯南' })).toEqual({
      code: 'conan',
      name: '名侦探柯南',
      logo: ''
    })
  })

  it('空值返回 null', () => {
    expect(normalizeProductBrand(null)).toBeNull()
    expect(normalizeProductBrand('')).toBeNull()
    expect(normalizeProductBrand({ code: 'empty' })).toBeNull()
  })
})

describe('normalizeProduct', () => {
  it('只有 id 时保留展示标识，但首次和重复归一化都不能用于收藏', () => {
    const product = normalizeProduct({ id: 25, product_code: ' ', code: '' })
    expect(product.code).toBe('prd_25')
    expect(getProductFavoriteCode(product)).toBe('')
    expect(getProductFavoriteCode(normalizeProduct(product))).toBe('')
    expect(getProductFavoriteCode(normalizeProduct({}))).toBe('')
  })

  it('明确返回的业务码即使与推导格式一致也可以收藏，并保留大小写', () => {
    expect(getProductFavoriteCode(normalizeProduct({ product_code: 'prd_25' }))).toBe('prd_25')
    expect(getProductFavoriteCode(normalizeProduct({ id: 25, code: 'prd_25' }))).toBe('prd_25')
    expect(getProductFavoriteCode(normalizeProduct({ product_code: ' AbC ' }))).toBe('AbC')
  })

  it('兼容旧接口的字符串品牌、蛇形价格与 id', () => {
    const product = normalizeProduct({
      id: 25,
      code: 'prd_25',
      name: '测试商品',
      price: 7999,
      sale_price: 6999,
      brand: '测试品牌',
      favorite_count: 0
    })

    expect(product.id).toBe(25)
    expect(product.code).toBe('prd_25')
    expect(product.brand).toEqual({ code: '', name: '测试品牌', logo: '' })
    expect(product.salePrice).toBe(6999)
    expect(product.favorite_count).toBe(0)
  })

  it('新契约缺少 id 与 favorite_count 时不生成字段', () => {
    const product = normalizeProduct({
      product_code: 'prd_26',
      name: '测试商品',
      price: 7999,
      salePrice: 6999,
      brand: null
    })

    expect(product).not.toHaveProperty('id')
    expect(product).not.toHaveProperty('product_code')
    expect(product.code).toBe('prd_26')
    expect(product).not.toHaveProperty('favorite_count')
    expect(product.brand).toBeNull()
    expect(product.price).toBe(7999)
    expect(product.salePrice).toBe(6999)
  })

  it('同时存在新旧字段时优先使用 product_code', () => {
    expect(normalizeProduct({ product_code: 'current', code: 'legacy' }).code).toBe('current')
  })

  it('透传创建时间、更新时间与分类名称', () => {
    const product = normalizeProduct({
      code: 'prd_7',
      name: '汤姆猫',
      category_name: '猫和老鼠',
      create_time: '2025-09-15T12:57:48Z',
      update_time: '2026-04-09T12:31:59Z',
      is_new: true
    })

    expect(product.category_name).toBe('猫和老鼠')
    expect(product.create_time).toBe('2025-09-15T12:57:48Z')
    expect(product.update_time).toBe('2026-04-09T12:31:59Z')
    expect(product.is_new).toBe(true)
  })

  it('Mock 数据使用 reviewCount 时回填 favorite_count', () => {
    const product = normalizeProduct({ code: 'CHAR-1', reviewCount: 12 })
    expect(product.favorite_count).toBe(12)
  })
})
