export default defineEventHandler((event) =>
  proxyOnly(event, '/checkin/do', { method: 'POST', body: {} })
)
