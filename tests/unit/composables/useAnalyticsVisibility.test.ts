// @vitest-environment happy-dom
import { computed, defineComponent, h, nextTick, ref, shallowRef } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { useAnalyticsVisibility } from '../../../app/composables/useAnalyticsVisibility'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('reports only after continuous visibility and cancels when the active item changes', async () => {
  vi.useFakeTimers()
  let observer: IntersectionObserverCallback
  class FakeObserver {
    constructor(callback: IntersectionObserverCallback) {
      observer = callback
    }
    observe() {}
    disconnect() {}
  }
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  const active = ref(10)
  const report = vi.fn()
  const wrapper = mount(
    defineComponent({
      setup() {
        const root = shallowRef<HTMLElement>()
        useAnalyticsVisibility(
          root,
          computed(() => active.value),
          () => '/blog',
          report
        )
        return () => h('div', { ref: root }, [h('div', { class: 'carousel-card is-current' })])
      }
    })
  )
  await nextTick()
  const visible = (ratio: number) =>
    observer(
      [{ isIntersecting: ratio > 0, intersectionRatio: ratio } as IntersectionObserverEntry],
      {} as IntersectionObserver
    )
  visible(0.7)
  vi.advanceTimersByTime(900)
  visible(0.4)
  vi.advanceTimersByTime(1000)
  expect(report).not.toHaveBeenCalled()
  visible(0.5)
  vi.advanceTimersByTime(999)
  expect(report).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(report).toHaveBeenCalledWith(10)
  visible(0.6)
  active.value = 11
  await nextTick()
  vi.advanceTimersByTime(1000)
  expect(report).toHaveBeenCalledTimes(1)
  wrapper.unmount()
})
