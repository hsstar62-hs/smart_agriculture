import { describe, expect, it } from 'vitest'
import { previewDesigns, previewEnvironmentMetrics } from './previewData'

describe('preview design catalog and mock environment', () => {
  it('defines six named and structurally distinct visual directions', () => {
    expect(previewDesigns.map(({ id }) => id)).toEqual([
      'omarchy', 'apple', 'scada', 'digital-twin', 'nature', 'command-center',
    ])
    expect(new Set(previewDesigns.map(({ accent }) => accent)).size).toBe(6)
  })

  it('covers the greenhouse air, soil, light and carbon dioxide indicators as simulation data', () => {
    const labels = previewEnvironmentMetrics.map(({ label }) => label)
    expect(labels).toEqual(expect.arrayContaining([
      '空气温度', '空气湿度', '土壤温度', '土壤湿度', '光照强度', 'CO₂ 浓度',
    ]))
    expect(previewEnvironmentMetrics.every(({ source }) => source === '模拟数据')).toBe(true)
  })
})
