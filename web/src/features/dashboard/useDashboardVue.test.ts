/* eslint-disable vue/one-component-per-file */
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDashboardSnapshot } from '@/test/factories'

const loadDashboard = vi.hoisted(() => vi.fn())
vi.mock('@/features/dashboard/api', () => ({ loadDashboard }))

import { useDashboardVue } from './useDashboardVue'

describe('useDashboardVue', () => {
  beforeEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
    loadDashboard.mockResolvedValue(createDashboardSnapshot())
  })

  it('shows loading immediately when retrying an initial failure and then restores the dashboard', async () => {
    loadDashboard.mockRejectedValueOnce(new Error('temporary failure'))
    let complete!: (value: ReturnType<typeof createDashboardSnapshot>) => void
    let state!: ReturnType<typeof useDashboardVue>
    const Host = defineComponent({
      setup() {
        state = useDashboardVue('greenhouse-1', ref<6 | 24>(24))
        return () => h('span', state.isLoading.value ? 'loading' : state.error.value?.message ?? 'ready')
      },
    })
    const wrapper = mount(Host)
    await flushPromises()
    expect(state.error.value?.message).toBe('temporary failure')
    loadDashboard.mockImplementationOnce(() => new Promise(resolve => { complete = resolve }))
    state.refresh()
    await flushPromises()
    expect(state.isLoading.value).toBe(true)
    expect(state.error.value).toBeNull()
    complete(createDashboardSnapshot())
    await flushPromises()
    expect(state.snapshot.value?.greenhouse.name).toBe('运城番茄示范温室')
    expect(state.isLoading.value).toBe(false)
    wrapper.unmount()
  })

  it('loads the selected range, force-refreshes every 10 seconds, and clears polling on unmount', async () => {
    vi.useFakeTimers()
    const range = ref<6 | 24>(24)
    let state!: ReturnType<typeof useDashboardVue>
    const Host = defineComponent({
      setup() {
        state = useDashboardVue('greenhouse-1', range, { pollIntervalMs: 10_000 })
        return () => h('span', state.snapshot.value?.greenhouse.name ?? 'loading')
      },
    })
    const wrapper = mount(Host)
    await flushPromises()

    expect(state.snapshot.value?.greenhouse.name).toBe('运城番茄示范温室')
    expect(loadDashboard).toHaveBeenCalledOnce()
    expect(loadDashboard.mock.calls[0]?.[0]).toBe('greenhouse-1')
    expect(loadDashboard.mock.calls[0]?.[2]).not.toHaveProperty('pollIntervalMs')

    await vi.advanceTimersByTimeAsync(10_000)
    expect(loadDashboard).toHaveBeenCalledTimes(2)
    expect(loadDashboard.mock.calls[1]?.[2]).toMatchObject({ forceRefresh: true })

    range.value = 6
    await flushPromises()
    expect(loadDashboard).toHaveBeenCalledTimes(3)
    expect(state.isLoading.value).toBe(false)

    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(loadDashboard).toHaveBeenCalledTimes(3)
  })

  it('keeps the existing 60-second poll for callers without an override', async () => {
    vi.useFakeTimers()
    const range = ref<6 | 24>(24)
    const Host = defineComponent({
      setup() {
        useDashboardVue('greenhouse-1', range)
        return () => h('span', 'dashboard')
      },
    })
    const wrapper = mount(Host)
    await flushPromises()

    await vi.advanceTimersByTimeAsync(59_999)
    expect(loadDashboard).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(1)
    expect(loadDashboard).toHaveBeenCalledTimes(2)

    wrapper.unmount()
    vi.useRealTimers()
  })

  it('keeps the last snapshot and exposes a recoverable refresh error', async () => {
    loadDashboard
      .mockResolvedValueOnce(createDashboardSnapshot())
      .mockRejectedValueOnce(new Error('网络中断'))
    const range = ref<6 | 24>(24)
    let state!: ReturnType<typeof useDashboardVue>
    const Host = defineComponent({
      setup() {
        state = useDashboardVue('greenhouse-1', range)
        return () => h('span', state.error.value?.message ?? 'ok')
      },
    })
    const wrapper = mount(Host)
    await flushPromises()
    state.refresh()
    await flushPromises()

    expect(state.snapshot.value).not.toBeNull()
    expect(state.error.value?.message).toBe('网络中断')
    wrapper.unmount()
  })

  it('stops loading and exposes an error when a dashboard request never completes', async () => {
    vi.useFakeTimers()
    let requestSignal: AbortSignal | undefined
    loadDashboard.mockImplementation(
      (_greenhouseId, _sinceIso, options?: { signal?: AbortSignal }) => {
        requestSignal ??= options?.signal
        return new Promise((_resolve, reject) => {
          requestSignal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          )
        })
      },
    )
    const range = ref<6 | 24>(24)
    let state!: ReturnType<typeof useDashboardVue>
    const Host = defineComponent({
      setup() {
        state = useDashboardVue('greenhouse-1', range)
        return () => h('span', state.isLoading.value ? '正在加载温室监测数据' : '加载已结束')
      },
    })
    const wrapper = mount(Host)
    await flushPromises()
    expect(state.isLoading.value).toBe(true)

    await vi.advanceTimersByTimeAsync(15_000)
    await flushPromises()

    expect(state.isLoading.value).toBe(false)
    expect(state.error.value?.message).toBe('温室监测数据请求超时，请检查网络后重试。')
    expect(requestSignal?.aborted).toBe(true)
    wrapper.unmount()
    vi.useRealTimers()
  })

  it('shows a retryable message when a shared request is aborted by its original route', async () => {
    loadDashboard.mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'))
    const range = ref<6 | 24>(24)
    let state!: ReturnType<typeof useDashboardVue>
    const Host = defineComponent({
      setup() {
        state = useDashboardVue('greenhouse-1', range)
        return () => h('span', state.error.value?.message ?? '正在加载')
      },
    })
    const wrapper = mount(Host)
    await flushPromises()

    expect(state.error.value?.message).toBe('温室监测数据请求已中断，请检查网络后重试。')
    wrapper.unmount()
  })

  it('waits for a greenhouse selection and reloads when the selected greenhouse changes', async () => {
    vi.useFakeTimers()
    const greenhouseId = ref('')
    const range = ref<6 | 24>(24)
    let state!: ReturnType<typeof useDashboardVue>
    const Host = defineComponent({
      setup() {
        state = useDashboardVue(greenhouseId, range)
        return () => h('span', state.snapshot.value?.greenhouse.name ?? 'waiting')
      },
    })
    const wrapper = mount(Host)
    await flushPromises()
    expect(loadDashboard).not.toHaveBeenCalled()
    expect(state.isLoading.value).toBe(false)

    greenhouseId.value = 'greenhouse-2'
    await flushPromises()
    expect(loadDashboard).toHaveBeenCalledWith(
      'greenhouse-2',
      expect.any(String),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    expect(state.snapshot.value?.greenhouse.name).toBe('运城番茄示范温室')

    wrapper.unmount()
    vi.useRealTimers()
  })
})
