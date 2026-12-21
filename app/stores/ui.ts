import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useToast } from '#imports'
import { MOCK_READ_ONLY } from '../../shared/mockMode'
import { useMockMode } from '~/composables/useMockMode'

export const useUiStore = defineStore('ui', () => {
  const { enabled } = useMockMode()
  // 每个接口只保留最近一次返回的数据源，SSR 结果随 Pinia 一起水合。
  const fallbackPaths = ref<string[]>([])

  const pageRevision = ref(0)
  // 价格开关由布局预取，跨页面复用；其余降级记录仅属于发起请求的页面。
  const globalPaths = new Set(['/api/v1/site/price-switch'])

  function resetPageSources() {
    pageRevision.value++
    fallbackPaths.value = fallbackPaths.value.filter((path) => globalPaths.has(path))
  }

  function recordDataSource(path: string, source: string | null, revision = pageRevision.value) {
    if (!import.meta.dev || enabled.value || !source) return
    if (revision !== pageRevision.value && !globalPaths.has(path)) return
    const index = fallbackPaths.value.indexOf(path)
    if (source === 'mock' && index < 0) fallbackPaths.value.push(path)
    if (source === 'backend' && index >= 0) fallbackPaths.value.splice(index, 1)
  }

  const toast = import.meta.client ? useToast() : null
  let noticeQueued = false

  function blockMockWrite() {
    if (!enabled.value) return false
    // Nuxt UI 下一帧才将消息加入列表，同步触发的请求也只入队一次。
    if (toast && !noticeQueued) {
      noticeQueued = true
      toast.add({ id: 'mock-read-only', title: MOCK_READ_ONLY, color: 'info', duration: 3000 })
      queueMicrotask(() => {
        noticeQueued = false
      })
    }
    return true
  }

  // Auth Modal State
  const authModalOpen = ref(false)
  const authModalView = ref<'login' | 'register'>('login')

  // Auth Modal Actions
  const openAuthModal = (view: 'login' | 'register' = 'login') => {
    authModalView.value = view
    authModalOpen.value = true
  }

  const closeAuthModal = () => {
    authModalOpen.value = false
  }

  return {
    pageRevision,
    resetPageSources,
    fallbackPaths,
    recordDataSource,
    blockMockWrite,
    // Auth Modal
    authModalOpen,
    authModalView,
    openAuthModal,
    closeAuthModal
  }
})
