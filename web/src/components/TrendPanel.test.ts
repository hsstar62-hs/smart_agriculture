import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSensorReading } from '@/test/factories'
import * as echarts from 'echarts/core'
import TrendPanel from './TrendPanel.vue'
import './trendRenderer'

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

  it('updates live readings on the existing chart instance without a loading flash', async () => {
    const first = createSensorReading({
      id: 'first-reading',
      value: 22.1,
      recorded_at: '2026-11-12T09:00:00Z',
    })
    const wrapper = mount(TrendPanel, {
      props: {
        metric: 'air_temperature',
        rangeHours: 24,
        readings: [first],
      },
    })
    await flushPromises()
    const chartElement = wrapper.get('.trend-chart').element
    const initialOptionUpdates = chartMocks.setOption.mock.calls.length

    await wrapper.setProps({
      readings: [
        first,
        createSensorReading({
          id: 'second-reading',
          value: 22.8,
          recorded_at: '2026-11-12T09:05:00Z',
        }),
      ],
    })
    await flushPromises()

    expect(echarts.init).toHaveBeenCalledOnce()
    expect(chartMocks.dispose).not.toHaveBeenCalled()
    expect(wrapper.get('.trend-chart').element).toBe(chartElement)
    expect(wrapper.find('.chart-empty').exists()).toBe(false)
    expect(chartMocks.setOption.mock.calls.length).toBeGreaterThan(initialOptionUpdates)
    expect(chartMocks.setOption.mock.calls.at(-1)?.[1]).toEqual({
      notMerge: false,
      replaceMerge: ['series'],
    })

    wrapper.unmount()
    expect(chartMocks.dispose).toHaveBeenCalledOnce()
  })

  it('renders a five-minute median as one plain line and explains the raw sample spread', async () => {
    const wrapper = mount(TrendPanel, {
      props: {
        metric: 'air_temperature',
        rangeHours: 24,
        aggregationMinutes: 5,
        readings: [
          createSensorReading({ id: 'a', value: 23, recorded_at: '2026-11-12T09:00:00Z' }),
          createSensorReading({ id: 'b', value: 24, recorded_at: '2026-11-12T09:01:00Z' }),
          createSensorReading({ id: 'c', value: 80, recorded_at: '2026-11-12T09:02:00Z' }),
          createSensorReading({ id: 'd', value: 25, recorded_at: '2026-11-12T09:04:00Z' }),
          createSensorReading({ id: 'e', value: 26, recorded_at: '2026-11-12T09:06:00Z' }),
          createSensorReading({ id: 'f', value: 28, recorded_at: '2026-11-12T09:07:00Z' }),
        ],
      },
    })
    await flushPromises()

    const option = vi.mocked(chartMocks.setOption).mock.calls.at(-1)?.[0] as {
      animation: boolean
      tooltip: { formatter: (params: unknown) => string }
      series: Array<{
        data: number[][]
        showSymbol: boolean
        smooth: boolean
        areaStyle?: unknown
        lineStyle: { width: number }
      }>
    }
    const line = option.series[0]!
    expect(line.data).toEqual([
      [Date.parse('2026-11-12T09:00:00.000Z'), 24.5, 4, 23, 80],
      [Date.parse('2026-11-12T09:05:00.000Z'), 27, 2, 26, 28],
    ])
    expect(line.showSymbol).toBe(false)
    expect(line.smooth).toBe(false)
    expect(line.areaStyle).toBeUndefined()
    expect(option.animation).toBe(false)
    expect(option.tooltip.formatter([{ data: line.data[0] }])).toContain('4 条实测')
    expect(option.tooltip.formatter([{ data: line.data[0] }])).toContain('23–80 °C')
    expect(wrapper.get('.section-caption').text()).toContain('5 分钟窗口中位数')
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

  it('keeps the last successful line visible when a tail refresh fails', () => {
    const wrapper = mount(TrendPanel, {
      props: {
        metric: 'air_temperature',
        rangeHours: 24,
        readings: [createSensorReading({ value: 22.1 })],
        error: '网络中断',
      },
    })

    expect(wrapper.find('.trend-chart').exists()).toBe(true)
    expect(wrapper.get('.trend-refresh-error').text()).toContain('网络中断')
    expect(wrapper.get('.section-caption').text()).toContain('保留上次曲线')
    wrapper.unmount()
  })

  it('shows an empty trend without initializing a chart', () => {
    const wrapper = mount(TrendPanel, {
      props: { metric: 'air_temperature', rangeHours: 24, readings: [] },
    })
    expect(wrapper.text()).toContain('暂无实际趋势读数')
    expect(echarts.init).not.toHaveBeenCalled()
  })
})
