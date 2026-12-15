import { describe, it, expect } from 'vitest'
import { visible, handlesEnvironment, applicants, type Job } from './jobs'
import { scenarios, steps } from './drills'

describe('岗位与演练范围', () => {
  it('将管理入口留给管理员', () => {
    for (const job of [...applicants, 'viewer'] as Job[]) {
      expect(visible(job, '/ops/Jobs/')).toBe(false)
      expect(visible(job, '/ops/account-review')).toBe(false)
      expect(handlesEnvironment(job)).toBe(job === 'grower')
    }
    expect(visible('admin', '/ops/jobs')).toBe(true)
    expect(handlesEnvironment('admin')).toBe(true)
  })
  it('按职责提供菜单', () => {
    expect(visible('data', '/ops/audit')).toBe(true)
    expect(visible('data', '/ops/devices')).toBe(false)
    expect(visible('network', '/ops/history')).toBe(false)
    expect(visible('network', '/ops/integrations/mqtt')).toBe(true)
    expect(visible('grower', '/ops/alarms')).toBe(true)
    expect(visible('device', '/ops/greenhouse')).toBe(true)
    expect(visible('director', '/ops/history')).toBe(true)
  })
  it('每个场景都有完整的七阶段读数', () => {
    expect(Object.keys(scenarios)).toHaveLength(13)
    for (const scenario of Object.values(scenarios))
      expect(scenario.values).toHaveLength(steps.length)
  })
})
