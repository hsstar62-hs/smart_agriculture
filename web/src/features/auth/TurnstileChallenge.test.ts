import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TurnstileChallenge from './TurnstileChallenge.vue'

interface TurnstileRenderOptions {
  callback: (token: string) => void
  'expired-callback': () => void
  'error-callback': (errorCode: string) => boolean
}

interface TurnstileApiMock {
  render: ReturnType<typeof vi.fn<(container: HTMLElement, options: TurnstileRenderOptions) => string>>
  reset: ReturnType<typeof vi.fn>
  remove: ReturnType<typeof vi.fn>
}

function mountChallenge(siteKey = 'public-site-key') {
  return mount(TurnstileChallenge, { props: { siteKey } })
}

function turnstileApi(): TurnstileApiMock {
  const api: TurnstileApiMock = {
    render: vi.fn(() => 'widget-1'),
    reset: vi.fn(),
    remove: vi.fn(),
  }
  Object.defineProperty(window, 'turnstile', { configurable: true, value: api })
  return api
}

function findScript() {
  const script = document.querySelector<HTMLScriptElement>('#cloudflare-turnstile-api')
  if (!script) throw new Error('Turnstile API script was not added')
  return script
}

describe('TurnstileChallenge', () => {
  beforeEach(() => {
    document.querySelector('#cloudflare-turnstile-api')?.remove()
    delete (window as Window & { turnstile?: TurnstileApiMock }).turnstile
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.useRealTimers()
  })

  it('renders the official widget and emits its short-lived token', async () => {
    const wrapper = mountChallenge()
    const script = findScript()
    const api = turnstileApi()
    script.dispatchEvent(new Event('load'))
    await flushPromises()

    expect(script.src).toBe('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit')
    expect(api.render).toHaveBeenCalledOnce()
    const options = api.render.mock.calls[0]?.[1] as TurnstileRenderOptions
    options.callback('turnstile-response')

    expect(wrapper.emitted('verified')).toEqual([['turnstile-response']])
    wrapper.unmount()
  })

  it('clears the token when the challenge expires and exposes a reset action', async () => {
    const wrapper = mountChallenge()
    const script = findScript()
    const api = turnstileApi()
    script.dispatchEvent(new Event('load'))
    await flushPromises()
    const options = api.render.mock.calls[0]?.[1] as TurnstileRenderOptions
    options.callback('expired-soon')
    options['expired-callback']()
    await flushPromises()

    expect(wrapper.emitted('expired')).toHaveLength(1)
    expect(wrapper.get('[role="status"]').text()).toContain('验证已过期')
    ;(wrapper.vm as unknown as { reset(): void }).reset()
    expect(api.reset).toHaveBeenCalledWith('widget-1')
    wrapper.unmount()
  })

  it('fails closed when the public sitekey is not configured', async () => {
    const wrapper = mountChallenge('')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('尚未配置人机验证')
    expect(document.querySelector('#cloudflare-turnstile-api')).toBeNull()
    expect(wrapper.emitted('error')).toHaveLength(1)
    wrapper.unmount()
  })

  it('keeps the challenge unavailable when the Cloudflare script fails', async () => {
    const wrapper = mountChallenge()
    const script = document.querySelector<HTMLScriptElement>('#cloudflare-turnstile-api')
    if (!script) throw new Error('Turnstile API script was not added')
    script.dispatchEvent(new Event('error'))
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('无法加载人机验证')
    expect(wrapper.emitted('error')).toHaveLength(1)
    wrapper.unmount()
  })

  it('replaces a failed script on manual retry without a page reload', async () => {
    const wrapper = mountChallenge()
    const original = findScript()
    original.dispatchEvent(new Event('error'))
    await flushPromises()
    await wrapper.get('button').trigger('click')
    expect(findScript()).not.toBe(original)
    const api = turnstileApi()
    findScript().dispatchEvent(new Event('load'))
    expect(api.render).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('acknowledges handled widget errors to Cloudflare', async () => {
    const wrapper = mountChallenge()
    const script = findScript()
    const api = turnstileApi()
    script.dispatchEvent(new Event('load'))
    await flushPromises()
    const options = api.render.mock.calls[0]?.[1] as TurnstileRenderOptions

    expect(options['error-callback']('test-error')).toBe(true)
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('人机验证失败')
    expect(wrapper.emitted('error')).toHaveLength(1)
    wrapper.unmount()
  })

  it('marks a stalled script unavailable after the load timeout', async () => {
    vi.useFakeTimers()
    const wrapper = mountChallenge()
    await vi.advanceTimersByTimeAsync(15_000)

    expect(wrapper.get('[role="alert"]').text()).toContain('加载超时')
    expect(wrapper.emitted('error')).toHaveLength(1)
    wrapper.unmount()
  })

  it('removes its widget and script listeners when unmounted', async () => {
    const wrapper = mountChallenge()
    const script = findScript()
    const api = turnstileApi()
    script.dispatchEvent(new Event('load'))
    const removeListener = vi.spyOn(script, 'removeEventListener')
    await flushPromises()
    wrapper.unmount()

    expect(api.remove).toHaveBeenCalledWith('widget-1')
    expect(removeListener).toHaveBeenCalledWith('load', expect.any(Function))
    expect(removeListener).toHaveBeenCalledWith('error', expect.any(Function))
  })
})
