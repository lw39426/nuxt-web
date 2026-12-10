export function useHumanConsultationAnalytics(entryId: string) {
  const { $trackAnalytics } = useNuxtApp()
  const route = useRoute()
  onMounted(() => {
    watch(
      () => route.fullPath,
      () => {
        $trackAnalytics('custom', 'analytics_coverage', {
          feature: 'consultation',
          entry_id: entryId
        })
      },
      { immediate: true, flush: 'post' }
    )
  })
  return () => $trackAnalytics('click', 'human_consultation_click', { entry_id: entryId })
}
