// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { computed, onUnmounted, reactive, ref, shallowRef, watch } from 'vue'
import AuthModal from '~/components/AuthModal.vue'

const mocks = vi.hoisted(() => ({
  loginByUsername: vi.fn(),
  register: vi.fn(),
  getCode: vi.fn(),
  setAuth: vi.fn(),
  toast: vi.fn()
}))
vi.mock('~/composables/useAuth', () => ({ useAuth: () => mocks }))
vi.mock('~/stores/auth', () => ({ useAuthStore: () => ({ setAuth: mocks.setAuth }) }))
let ui: ReturnType<typeof reactive<{ authModalOpen: boolean; authModalView: 'login' | 'register' }>>
vi.mock('~/stores/ui', () => ({
  useUiStore: () => ({
    get authModalOpen() {
      return ui.authModalOpen
    },
    get authModalView() {
      return ui.authModalView
    },
    closeAuthModal: () => {
      ui.authModalOpen = false
    },
    openAuthModal: (view: 'login' | 'register') => {
      ui.authModalView = view
      ui.authModalOpen = true
    }
  })
}))

function render() {
  return mount(AuthModal, {
    global: { stubs: { Teleport: true } }
  })
}
beforeEach(() => {
  vi.clearAllMocks()
  ui = reactive({ authModalOpen: true, authModalView: 'login' })
  for (const [key, value] of Object.entries({
    computed,
    onUnmounted,
    reactive,
    ref,
    shallowRef,
    watch
  })) {
    vi.stubGlobal(key, value)
  }
  vi.stubGlobal('useToast', () => ({ add: mocks.toast }))
  mocks.getCode.mockResolvedValue({ isOpen: true, image: 'data:image/png;base64,abc' })
  mocks.register.mockResolvedValue({})
  mocks.loginByUsername.mockResolvedValue({ access_token: 'token', refresh_token: 'refresh' })
})
afterEach(() => vi.unstubAllGlobals())

it.each(['login', 'register'] as const)(
  'clears all inputs after closing and reopening %s',
  async (view) => {
    ui.authModalView = view
    const wrapper = render()
    await flushPromises()
    for (const input of wrapper.findAll('input:not([type=checkbox])'))
      await input.setValue('previous-value')
    await wrapper.get('form').trigger('submit')
    ui.authModalOpen = false
    await flushPromises()
    ui.authModalOpen = true
    await flushPromises()
    expect(
      wrapper.findAll('input:not([type=checkbox])').every((input) => input.element.value === '')
    ).toBe(true)
    expect(wrapper.findAll('[aria-invalid="true"]')).toHaveLength(0)
    wrapper.unmount()
  }
)

it.each([false, true])(
  'shows registration captcha only when isOpen is true (%s)',
  async (enabled) => {
    ui.authModalView = 'register'
    mocks.getCode.mockResolvedValue({ isOpen: enabled, image: 'data:image/png;base64,abc' })
    const wrapper = render()
    await flushPromises()
    expect(wrapper.find('button[aria-label="刷新图形验证码"]').exists()).toBe(enabled)
    if (!enabled) {
      const inputs = wrapper.findAll('input:not([type=checkbox])')
      await inputs[0]!.setValue('13800138000')
      await inputs[2]!.setValue('password')
      await inputs[3]!.setValue('password')
      await wrapper.get('form').trigger('submit')
      await flushPromises()
      expect(mocks.register).toHaveBeenCalledWith({
        username: '13800138000',
        phone: '13800138000',
        password: 'password'
      })
    }
    wrapper.unmount()
  }
)

it('keeps third-party icon buttons and explains availability when clicked', async () => {
  const wrapper = render()
  for (const name of ['微信', 'GitHub', 'Google']) {
    await wrapper.get(`button[aria-label="${name}登录"]`).trigger('click')
    expect(mocks.toast).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: `${name}登录暂未开放`
      })
    )
  }
  expect(mocks.loginByUsername).not.toHaveBeenCalled()
  wrapper.unmount()
})

it('shows inline login errors and removes unavailable phone and scan entries', async () => {
  const wrapper = render()
  expect(wrapper.text()).not.toContain('手机号验证码登录')
  expect(wrapper.text()).not.toContain('扫码登录')
  await wrapper.get('form').trigger('submit')
  expect(wrapper.text()).toContain('请输入用户名或注册手机号')
  expect(wrapper.text()).toContain('请输入密码')
  expect(mocks.loginByUsername).not.toHaveBeenCalled()
  expect(mocks.toast).not.toHaveBeenCalled()
  const inputs = wrapper.findAll('input:not([type=checkbox])')
  await inputs[0]!.setValue('13800138000')
  await inputs[1]!.setValue('password')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(mocks.loginByUsername).toHaveBeenCalledWith({
    username: '13800138000',
    password: 'password'
  })
  expect(mocks.setAuth).toHaveBeenCalled()
  wrapper.unmount()
})

it('shows a toast when the login request fails and allows another attempt', async () => {
  mocks.loginByUsername.mockRejectedValueOnce(new Error('用户名或密码错误'))
  const wrapper = render()
  const inputs = wrapper.findAll('input:not([type=checkbox])')
  await inputs[0]!.setValue('13800138000')
  await inputs[1]!.setValue('password')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(mocks.toast).toHaveBeenCalledWith(
    expect.objectContaining({
      title: '登录失败',
      description: '用户名或密码错误',
      color: 'error'
    })
  )
  expect(ui.authModalOpen).toBe(true)
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(mocks.loginByUsername).toHaveBeenCalledTimes(2)
  expect(ui.authModalOpen).toBe(false)
  wrapper.unmount()
})

it.each(['', ' 星星 '])(
  'uses phone as username and sends only a supplied nickname (%s)',
  async (nickname) => {
    ui.authModalView = 'register'
    const wrapper = render()
    await wrapper.get('form').trigger('submit')
    expect(mocks.register).not.toHaveBeenCalled()
    expect(mocks.toast).not.toHaveBeenCalled()
    const inputs = wrapper.findAll('input:not([type=checkbox])')
    await inputs[0]!.setValue('13800138000')
    await inputs[1]!.setValue(nickname)
    await inputs[2]!.setValue('password')
    await inputs[3]!.setValue('different')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.text()).toContain('两次输入的密码不一致')
    expect(mocks.register).not.toHaveBeenCalled()
    await inputs[3]!.setValue('password')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(mocks.register).toHaveBeenCalledWith({
      username: '13800138000',
      phone: '13800138000',
      password: 'password',
      ...(nickname.trim() ? { nickname: nickname.trim() } : {})
    })
    expect(ui.authModalView).toBe('login')
    expect(wrapper.get('input').element.value).toBe('13800138000')
    wrapper.unmount()
  }
)
