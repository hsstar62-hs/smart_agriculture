import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createAlarm, createSensorReading } from '@/test/factories'
import MetricGrid from './MetricGrid.vue'

describe('MetricGrid', () => {
  it('shows the latest valid reading, source, quality, and the other metric units', () => {
    const wrapper = mount(MetricGrid, {
      props: {
        mode: 'demo',
        isStale: false,
        readings: [
          createSensorReading({ metric: 'air_temperature', value: 22.1 }),
          createSensorReading({
            id: 'invalid-newer',
            metric: 'air_temperature',
            value: 99,
            quality: 'invalid',
            recorded_at: '2026-11-12T11:00:00Z',
          }),
          createSensorReading({ metric: 'air_humidity', value: 65, unit: '%' }),
        ],
      },
    })

    expect(wrapper.get('[aria-label="空气温度当前值"]').text()).toContain('22.1')
    expect(wrapper.get('[aria-label="空气温度当前值"]').text()).toContain('模拟数据')
    expect(wrapper.get('[aria-label="空气湿度当前值"]').text()).toContain('65')
    expect(wrapper.get('[aria-label="土壤湿度当前值"]').text()).toContain('—')
    expect(wrapper.text()).not.toContain('99')
  })

  it('shows a measured comparison and mini trend only when valid history exists', () => {
    const wrapper = mount(MetricGrid, {
      props: {
        mode: 'ops',
        isStale: false,
        alarms: [],
        readings: [
          createSensorReading({ id: 'air-old', metric: 'air_temperature', value: 22, recorded_at: '2026-11-12T08:00:00Z' }),
          createSensorReading({ id: 'air-current', metric: 'air_temperature', value: 24.5, recorded_at: '2026-11-12T09:00:00Z' }),
          createSensorReading({ id: 'air-invalid', metric: 'air_temperature', value: 99, quality: 'invalid', recorded_at: '2026-11-12T10:00:00Z' }),
          createSensorReading({ id: 'humidity-one', metric: 'air_humidity', value: 65, unit: '%' }),
        ],
      },
    })

    const temperature = wrapper.get('[aria-label="空气温度当前值"]')
    expect(temperature.get('.metric-card-change').text()).toContain('+2.5 °C')
    expect(temperature.get('.metric-card-trend polyline').attributes('points')?.split(' ')).toHaveLength(2)
    expect(wrapper.get('[aria-label="空气湿度当前值"]').text()).toContain('暂无历史对比')
    expect(wrapper.findAll('.metric-card-trend')).toHaveLength(1)
  })

  it('uses a neutral simulated-data source label independent of local or cloud storage', () => {
    const wrapper = mount(MetricGrid, {
      props: {
        mode: 'ops',
        isStale: false,
        alarms: [],
        readings: [createSensorReading({
          id: 'cloud-simulated-reading',
          metric: 'air_temperature',
          value: 24.6,
          ingest_source: 'simulated',
        })],
      },
    })

    expect(wrapper.get('[aria-label="空气温度当前值"]').text()).toContain('模拟数据')
    expect(wrapper.text()).not.toContain('本地模拟上传')
  })

  it('uses existing unresolved alarm severity for the matching metric only', () => {
    const wrapper = mount(MetricGrid, {
      props: {
        mode: 'ops',
        isStale: false,
        alarms: [createAlarm({ metric: 'soil_moisture', severity: 'critical', status: 'open' })],
        readings: [
          createSensorReading({ metric: 'air_temperature', value: 24 }),
          createSensorReading({ id: 'soil', metric: 'soil_moisture', value: 21, unit: '%' }),
        ],
      },
    })

    expect(wrapper.get('[aria-label="土壤湿度当前值"]').get('.metric-card-status').text()).toContain('异常')
    expect(wrapper.get('[aria-label="空气温度当前值"]').get('.metric-card-status').text()).toContain('正常')
    expect(wrapper.get('[aria-label="土壤湿度当前值"]').get('.metric-card-quality').text()).toContain('质量正常')
  })
})
