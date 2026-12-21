import { useUiStore } from '~/stores/ui'
import { mockModeChange } from '../../shared/mockMode'
import { useMockMode } from '~/composables/useMockMode'

export default defineNuxtPlugin(({ $router }) => {
  if (!import.meta.dev) return
  const { enabled, forced } = useMockMode()
  const ui = useUiStore()
  $router.afterEach((to, from, failure) => {
    // 首次水合保留 SSR 的记录，取消的跳转和当前页面内筛选也不清空。
    if (!failure && from.matched.length && to.path !== from.path) ui.resetPageSources()
  })

  // SPA 内切换也经过服务端，避免沿用旧登录态和页面缓存。
  $router.beforeEach((to) => {
    if (forced.value || mockModeChange(to.query.mock, enabled.value) === undefined) return
    const url = new URL($router.resolve(to).href, window.location.origin)
    if (url.origin === window.location.origin) window.location.assign(url)
    return false
  })
})
