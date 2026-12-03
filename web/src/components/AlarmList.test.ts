import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { createAlarm } from '@/test/factories'
import AlarmList from './AlarmList.vue'

describe('AlarmList', () => {
  it('labels severity and status and lets an operator request confirmation', async () => {
    const onAlarmAction = vi.fn(async () => undefined)
    const alarm = createAlarm({ severity: 'critical', status: 'open' })
    const wrapper = mount(AlarmList, {
      props: { alarms: [alarm], mode: 'ops', onAlarmAction },
    })

    expect(wrapper.text()).toContain('严重')
    expect(wrapper.text()).toContain('待确认')
    expect(wrapper.get('button').text()).toContain('确认告警')
    await wrapper.get('button').trigger('click')
    expect(onAlarmAction).toHaveBeenCalledWith(alarm)
  })

  it('reports an empty alarm list without inventing an incident', () => {
    const wrapper = mount(AlarmList, { props: { alarms: [], mode: 'demo' } })
    expect(wrapper.text()).toContain('暂无告警记录')
    expect(wrapper.find('.alarm-row').exists()).toBe(false)
  })

  it('shows the registered device and a direct link when the compact operations view provides them', () => {
    const wrapper = mount(AlarmList, {
      props: {
        alarms: [createAlarm({ device_id: 'sensor-1' })],
        mode: 'ops',
        deviceNames: { 'sensor-1': '空气温湿度节点 · STM32-T01' },
        viewAllHref: '/ops/alarms',
      },
      global: {
        stubs: {
          RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
        },
      },
    })

    expect(wrapper.text()).toContain('空气温湿度节点 · STM32-T01')
    expect(wrapper.get('a[href="/ops/alarms"]').text()).toContain('查看全部告警')
  })

  it('marks simulated alarms and exposes deletion only for resolved simulated rows', () => {
    const wrapper = mount(AlarmList, {
      props: {
        alarms: [
          createAlarm({ id: 'simulated-resolved', status: 'resolved', source: 'simulated' }),
          createAlarm({ id: 'rule-resolved', status: 'resolved', source: 'rule' }),
          createAlarm({ id: 'simulated-open', status: 'open', source: 'simulated' }),
        ],
        mode: 'ops',
        allowSimulatedDeletion: true,
        onAlarmDelete: vi.fn(async () => undefined),
      },
    })

    expect(wrapper.text()).toContain('模拟生成')
    expect(wrapper.findAll('.alarm-delete')).toHaveLength(1)
    expect(wrapper.find('.alarm-delete').attributes('aria-label')).toContain('删除模拟告警')
  })

  it('keeps the resolved simulated delete action hidden without administrator permission', () => {
    const wrapper = mount(AlarmList, {
      props: {
        alarms: [createAlarm({ status: 'resolved', source: 'simulated' })],
        mode: 'ops',
        allowSimulatedDeletion: false,
        onAlarmDelete: vi.fn(async () => undefined),
      },
    })

    expect(wrapper.find('.alarm-delete').exists()).toBe(false)
  })
})
