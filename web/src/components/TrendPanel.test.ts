import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSensorReading } from '@/test/factories'
import * as echarts from 'echarts/core'
import TrendPanel from './TrendPanel.vue'

const chartMocks = vi.hoisted(() => ({
  setOption: vi.fn(),
  resize: vi.fn(),
  dispose: vi.fn(),
}))

vi.mock('echarts/core', () => ({ use: vi.fn(), init: vi.fn(() => chartMocks) }))

describe('TrendPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('filters invalid readings, exposes controls, and disposes the chart', async () => {
    const wrapper = mount(TrendPanel, {
      props: {
        metric: 'air_temperature',
        rangeHours: 24,
        areaFill: true,
        readings: [
          createSensorReading({ value: 22.1, recorded_at: '2026-11-12T09:00:00Z' }),
          createSensorReading({
            id: 'invalid-reading',
            value: 99,
            quality: 'invalid',
            recorded_at: '2026-11-12T10:00:00Z',
          }),
        ],
      },
    })
    await flushPromises()

    expect(wrapper.get('[role="img"]').attributes('aria-label')).toBe('空气温度趋势图')
    expect(wrapper.get('#trend-accessible-summary').text()).toContain('1 条有效读数')
    expect(wrapper.get('#trend-accessible-summary').text()).not.toContain('99')
    expect(echarts.init).toHaveBeenCalledOnce()
    expect(chartMocks.setOption).toHaveBeenCalled()
    const option = vi.mocked(chartMocks.setOption).mock.calls.at(-1)?.[0] as {
      grid: { left: number; containLabel?: boolean }
      animation: boolean
      tooltip: { trigger?: string }
      series: Array<{
        data: Array<[number, number]>
        showSymbol: boolean
        smooth?: boolean
        areaStyle?: {
          color?: {
            type: string
            colorStops: Array<{ offset: number; color: string }>
          }
        }
      }>
    }
    expect(option.grid.left).toBe(52)
    expect(option.grid.containLabel).toBeUndefined()
    expect(option.animation).toBe(false)
    expect(option.series[0]?.data.map(([, value]) => value)).toEqual([22.1])
    expect(option.series[0]?.showSymbol).toBe(true)
    expect(option.series[0]?.smooth).toBe(false)
    expect(option.tooltip.trigger).toBe('axis')
    const gradient = option.series[0]?.areaStyle?.color
    expect(gradient?.type).toBe('linear')
    expect(gradient?.colorStops[0]?.color).toMatch(/^rgba\(/)

    await wrapper.get('#trend-metric').setValue('air_humidity')
    await wrapper.get('button[aria-pressed="false"]').trigger('click')
    expect(wrapper.emitted('metric-change')?.[0]).toEqual(['air_humidity'])
    expect(wrapper.emitted('range-change')?.[0]).toEqual([6])

    wrapper.unmount()
    expect(chartMocks.dispose).toHaveBeenCalledOnce()
  })

  it('animates the production operations trend when explicitly enabled', async () => {
    const wrapper = mount(TrendPanel, {
      props: {
        metric: 'air_temperature',
        rangeHours: 24,
        readings: [createSensorReading({ value: 22.1 })],
        animated: true,
      },
    })
    await flushPromises()

    const option = vi.mocked(chartMocks.setOption).mock.calls.at(-1)?.[0] as {
      animation: boolean
      animationDurationUpdate: number
      animationEasingUpdate: string
    }
    expect(option.animation).toBe(true)
    expect(option.animationDurationUpdate).toBe(280)
    expect(option.animationEasingUpdate).toBe('cubicOut')
    wrapper.unmount()
  })

  it('uses denser time ticks that scale with the selected range', async () => {
    const sixHourStartedAt = Date.now()
    const sixHourWrapper = mount(TrendPanel, {
      props: {
        metric: 'air_temperature',
        rangeHours: 6,
        readings: [createSensorReading({ value: 22.1 })],
      },
    })
    await flushPromises()

    const sixHourOption = vi.mocked(chartMocks.setOption).mock.calls.at(-1)?.[0] as {
      xAxis: {
        maxInterval: number
        min: number
        max: number
        axisLabel: { interval: number; hideOverlap: boolean }
      }
    }
    expect(sixHourOption.xAxis.maxInterval).toBe(30 * 60 * 1000)
    expect(sixHourOption.xAxis.axisLabel).toMatchObject({ interval: 1, hideOverlap: true })
    expect(sixHourOption.xAxis.max - sixHourOption.xAxis.min).toBe(6 * 60 * 60 * 1000)
    expect(sixHourOption.xAxis.min).toBeGreaterThanOrEqual(sixHourStartedAt - 6 * 60 * 60 * 1000)
    sixHourWrapper.unmount()

    const dayStartedAt = Date.now()
    const dayWrapper = mount(TrendPanel, {
      props: {
        metric: 'air_temperature',
        rangeHours: 24,
        readings: [createSensorReading({ value: 22.1 })],
      },
    })
    await flushPromises()
    const dayOption = vi.mocked(chartMocks.setOption).mock.calls.at(-1)?.[0] as {
      xAxis: { maxInterval: number; min: number; max: number }
    }
    expect(dayOption.xAxis.maxInterval).toBe(2 * 60 * 60 * 1000)
    expect(dayOption.xAxis.max - dayOption.xAxis.min).toBe(24 * 60 * 60 * 1000)
    expect(dayOption.xAxis.min).toBeGreaterThanOrEqual(dayStartedAt - 24 * 60 * 60 * 1000)
    dayWrapper.unmount()
  })

  it('shows trend loading and failure states without claiming missing data', () => {
    const loading = mount(TrendPanel, {
      props: {
        metric: 'air_temperature',
        rangeHours: 24,
        readings: [],
        isLoading: true,
      },
    })
    expect(loading.text()).toContain('正在加载实际读数')
    loading.unmount()

    const failed = mount(TrendPanel, {
      props: {
        metric: 'air_temperature',
        rangeHours: 24,
        readings: [],
        error: '趋势数据加载失败',
      },
    })
    expect(failed.text()).toContain('趋势数据加载失败')
    failed.unmount()
  })

  it('shows an empty trend without initializing a chart', () => {
    const wrapper = mount(TrendPanel, {
      props: { metric: 'air_temperature', rangeHours: 24, readings: [] },
    })
    expect(wrapper.text()).toContain('暂无实际趋势读数')
    expect(echarts.init).not.toHaveBeenCalled()
  })
})
