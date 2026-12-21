import { getMockProductList } from './mockStoreData'
import { getMockArticles } from './mockArticles'

// 只读演示数据，演示登录仅用于访问个人中心。
/** 演示账号的访问令牌（仅本地演示，不具备真实鉴权能力） */
export const DEMO_ACCESS_TOKEN = 'mock-demo-access-token'

/** 演示账号的刷新令牌 */
export const DEMO_REFRESH_TOKEN = 'mock-demo-refresh-token'

/** 演示账号固定用户 ID */
export const DEMO_USER_ID = 10001

/** 演示用户信息，结构与 GET /user/info 返回一致 */
const demoUser: Record<string, any> = {
  id: DEMO_USER_ID,
  username: 'demo',
  nickname: '林清和',
  phone: '13800136621',
  email: 'qinghe@example.com',
  gender: 2,
  bg_cover: '',
  avatar: '',
  description: '手办与角色周边收藏爱好者，正在一点点补齐自己的角色图鉴。',
  enable: 1,
  birthday: '1996-04-18',
  create_at: '2021-03-12T08:00:00Z'
}

/**
 * 构造登录成功响应数据
 * Mock 模式下任意非空账号密码都会登录到该固定演示身份
 */
export function buildDemoLoginResult() {
  return {
    access_token: DEMO_ACCESS_TOKEN,
    refresh_token: DEMO_REFRESH_TOKEN,
    user: {
      id: demoUser.id,
      username: demoUser.username,
      nickname: demoUser.nickname,
      avatar: demoUser.avatar
    }
  }
}

/** 构造刷新 Token 响应数据 */
export function buildDemoRefreshResult() {
  return { access_token: DEMO_ACCESS_TOKEN }
}

/** 获取演示用户信息副本，避免调用方直接修改内存对象 */
export function getDemoUserInfo() {
  return { ...demoUser }
}

/** 获取个人资料摘要，结构与 GET /user/profile 返回一致 */
export function getDemoProfile() {
  return {
    id: demoUser.id,
    nickname: demoUser.nickname,
    avatar: demoUser.avatar,
    gender: demoUser.gender,
    phone: demoUser.phone
  }
}

/** 将查询参数转为正整数，非法值回退默认值 */
export function toPositiveInt(value: unknown, fallback: number) {
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : fallback
}

/** 对数组做内存分页，返回分页后的列表与分页元信息 */
function paginate<T>(list: T[], page: number, pageSize: number) {
  const total = list.length
  const start = (page - 1) * pageSize
  return {
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
    list: list.slice(start, start + pageSize)
  }
}

/** 从目录生成只读记录，收藏记录 ID 与内容主键独立。 */
const demoFavorites = [
  ...getMockProductList()
    .filter((item) => item.code)
    .slice(0, 4)
    .map((item) => ({
      item_type: 'product' as const,
      item_code: item.code!,
      item_title: item.name || item.title || '',
      item_image: item.main_image || item.images?.[0] || '',
      item_description: item.description || '',
      item_detail: {
        product_code: item.code!,
        name: item.name || item.title || '',
        price: item.price,
        sale_price: item.sale_price ?? null
      }
    })),
  ...getMockArticles({ page: 1, pageSize: 2 }).articles.map((article) => ({
    item_type: 'article' as const,
    item_code: article.code,
    item_title: article.title,
    item_image: article.image,
    item_description: article.description,
    item_detail: { code: article.code, title: article.title }
  }))
].map((item, index) => ({
  ...item,
  id: 1001 + index,
  user_id: DEMO_USER_ID,
  created_at: new Date(Date.UTC(2026, 6, 20 - index, 8)).toISOString()
}))

/** 获取收藏列表（支持类型筛选项与分页） */
export function getDemoFavorites(itemType?: unknown, page = 1, pageSize = 10) {
  const type = typeof itemType === 'string' ? itemType : ''
  const filtered = type ? demoFavorites.filter((item) => item.item_type === type) : demoFavorites
  const { list, total, totalPages } = paginate(filtered, page, pageSize)
  return { favorites: list, page, pageSize, total, pages: totalPages }
}

/** 统计各类收藏数量 */
export function countDemoFavorites(itemType?: unknown) {
  const product = demoFavorites.filter((item) => item.item_type === 'product').length
  const article = demoFavorites.length - product
  const total =
    itemType === 'product' ? product : itemType === 'article' ? article : product + article
  return { total, product, article }
}

/** 查询指定内容是否已收藏 */
export function isDemoFavorited(itemType: string, itemCode: string) {
  return {
    item_type: itemType,
    item_code: itemCode,
    is_favorited: demoFavorites.some(
      (item) => item.item_type === itemType && item.item_code === itemCode
    )
  }
}

/** 初始订单数据，字段结构与 GET /orders 一致（status: 0 待付款 1 已支付 2 已发货 3 已完成 4 已取消） */
const demoOrders: Record<string, any>[] = [
  {
    id: 1,
    order_no: '20260722399481',
    total_amount: 1299,
    status: 2,
    created_at: '2026-07-22T10:31:00Z',
    address_id: 1,
    remark: '',
    items: [
      {
        product_id: 101,
        product_name: 'Aurora 主动降噪头戴式耳机',
        product_image: '',
        price: 1299,
        quantity: 1,
        title: 'Aurora 主动降噪头戴式耳机',
        image: '',
        spec: '午夜黑'
      }
    ]
  },
  {
    id: 2,
    order_no: '20260714288102',
    total_amount: 918,
    status: 0,
    created_at: '2026-07-14T19:02:00Z',
    address_id: 1,
    remark: '',
    items: [
      {
        product_id: 102,
        product_name: 'Keystone 68 客制化机械键盘',
        product_image: '',
        price: 749,
        quantity: 1,
        title: 'Keystone 68 客制化机械键盘',
        image: '',
        spec: '奶白 / 茶轴'
      },
      {
        product_id: 103,
        product_name: '恒温保冷不锈钢水壶 750ml',
        product_image: '',
        price: 169,
        quantity: 1,
        title: '恒温保冷不锈钢水壶 750ml',
        image: '',
        spec: '森林绿'
      }
    ]
  },
  {
    id: 3,
    order_no: '20260628177355',
    total_amount: 368,
    status: 3,
    created_at: '2026-06-28T09:47:00Z',
    address_id: 2,
    remark: '',
    items: [
      {
        product_id: 105,
        product_name: '手冲咖啡套装（含玻璃分享壶）',
        product_image: '',
        price: 368,
        quantity: 1,
        title: '手冲咖啡套装（含玻璃分享壶）',
        image: '',
        spec: '标准套装'
      }
    ]
  },
  {
    id: 4,
    order_no: '20260610091274',
    total_amount: 459,
    status: 1,
    created_at: '2026-06-10T15:25:00Z',
    address_id: 2,
    remark: '',
    items: [
      {
        product_id: 104,
        product_name: 'Lumen 护眼智能桌面台灯',
        product_image: '',
        price: 459,
        quantity: 1,
        title: 'Lumen 护眼智能桌面台灯',
        image: '',
        spec: '银色'
      }
    ]
  },
  {
    id: 5,
    order_no: '20260519044618',
    total_amount: 529,
    status: 4,
    created_at: '2026-05-19T08:12:00Z',
    address_id: 3,
    remark: '',
    items: [
      {
        product_id: 106,
        product_name: '轻量通勤双肩背包 22L',
        product_image: '',
        price: 529,
        quantity: 1,
        title: '轻量通勤双肩背包 22L',
        image: '',
        spec: '炭灰'
      }
    ]
  }
]

/** 获取订单列表（支持状态筛选与分页） */
export function getDemoOrders(query: Record<string, any> = {}) {
  const page = toPositiveInt(query.page, 1)
  const pageSize = toPositiveInt(query.pageSize, 10)
  const hasStatus = query.status !== undefined && query.status !== null && query.status !== ''
  const status = Number(query.status)
  const filtered =
    hasStatus && Number.isFinite(status)
      ? demoOrders.filter((order) => order.status === status)
      : demoOrders
  const { list, ...pagination } = paginate(filtered, page, pageSize)
  return { orders: list, pagination }
}

/** 获取订单详情（支持订单 ID 或订单号），不存在时返回 null */
export function getDemoOrder(id: unknown) {
  const key = String(id)
  return demoOrders.find((order) => String(order.id) === key || order.order_no === key) ?? null
}

/** 初始地址数据，字段结构与 GET /user/addresses 一致 */
const demoAddresses: Record<string, any>[] = [
  {
    id: 1,
    recipient_name: '林清和',
    phone: '138 0013 6621',
    address_line: '浙江省杭州市西湖区文三路 100 号 创意园 B 座 1802',
    is_default: true
  },
  {
    id: 2,
    recipient_name: '林清和',
    phone: '138 0013 6621',
    address_line: '浙江省杭州市拱墅区莫干山路 288 弄 5 幢 302 室',
    is_default: false
  },
  {
    id: 3,
    recipient_name: '林母',
    phone: '139 0057 1188',
    address_line: '江苏省苏州市姑苏区平江路 66 号 3 单元 101',
    is_default: false
  }
]

/** 获取地址列表 */
export function getDemoAddresses() {
  return { addresses: demoAddresses, total: demoAddresses.length }
}

/** 获取默认地址，无地址时返回 null */
export function getDefaultDemoAddress() {
  return demoAddresses.find((address) => address.is_default) ?? demoAddresses[0] ?? null
}
