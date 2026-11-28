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

  it('loads the selected range, polls every minute, and clears polling on unmount', async () => {
    vi.useFakeTimers()
    const range = ref<6 | 24>(24)
    let state!: ReturnType<typeof useDashboardVue>
    const Host = defineComponent({
      setup() {
        state = useDashboardVue('greenhouse-1', range)
        return () => h('span', state.snapshot.value?.greenhouse.name ?? 'loading')
      },
    })
    const wrapper = mount(Host)
    await flushPromises()

    expect(state.snapshot.value?.greenhouse.name).toBe('运城番茄示范温室')
    expect(loadDashboard).toHaveBeenCalledOnce()
    expect(loadDashboard.mock.calls[0]?.[0]).toBe('greenhouse-1')

    await vi.advanceTimersByTimeAsync(60_000)
    expect(loadDashboard).toHaveBeenCalledTimes(2)

    range.value = 6
    await flushPromises()
    expect(loadDashboard).toHaveBeenCalledTimes(3)
    expect(state.isLoading.value).toBe(false)

    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(loadDashboard).toHaveBeenCalledTimes(3)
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
    expect(loadDashboard).toHaveBeenCalledWith('greenhouse-2', expect.any(String))
    expect(state.snapshot.value?.greenhouse.name).toBe('运城番茄示范温室')

    wrapper.unmount()
    vi.useRealTimers()
  })
})
