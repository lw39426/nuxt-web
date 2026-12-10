import { watch, type ComputedRef, type Ref } from 'vue'

export function useAnalyticsVisibility(
  container: Readonly<Ref<HTMLElement | null | undefined>>,
  activeId: ComputedRef<number | undefined>,
  pageKey: () => string,
  report: (id: number) => void
) {
  watch(
    [container, activeId, pageKey],
    ([element, id], _, onCleanup) => {
      if (!element || id === undefined || typeof IntersectionObserver === 'undefined') return
      const active = element.querySelector('.carousel-card.is-current')
      if (!active) return
      let visible = false
      let timeout: ReturnType<typeof setTimeout> | undefined
      const update = () => {
        clearTimeout(timeout)
        if (visible && !document.hidden) timeout = setTimeout(() => report(id), 1000)
      }
      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries.at(-1)
          visible = !!entry?.isIntersecting && entry.intersectionRatio >= 0.5
          update()
        },
        { threshold: [0.5] }
      )
      observer.observe(active)
      document.addEventListener('visibilitychange', update)
      onCleanup(() => {
        clearTimeout(timeout)
        observer.disconnect()
        document.removeEventListener('visibilitychange', update)
      })
    },
    { immediate: true, flush: 'post' }
  )
}
