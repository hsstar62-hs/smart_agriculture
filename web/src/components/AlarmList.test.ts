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

  it('asks for confirmation before exposing resolved-alarm deletion and never offers it for active alarms', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const onAlarmDelete = vi.fn(async () => undefined)
    const wrapper = mount(AlarmList, {
      props: {
        alarms: [
          createAlarm({ id: 'resolved', status: 'resolved', source: 'simulated' }),
          createAlarm({ id: 'resolved-rule', status: 'resolved', source: 'rule' }),
          createAlarm({ id: 'open', status: 'open' }),
        ],
        mode: 'ops',
        onAlarmDelete,
        allowSimulatedDeletion: true,
      },
    })

    expect(wrapper.findAll('.alarm-delete')).toHaveLength(1)
    expect(wrapper.get('.alarm-delete').text()).toContain('删除')
    await wrapper.get('.alarm-delete').trigger('click')
    expect(confirm).toHaveBeenCalledOnce()
    expect(onAlarmDelete).not.toHaveBeenCalled()

    confirm.mockReturnValue(true)
    await wrapper.get('.alarm-delete').trigger('click')
    expect(onAlarmDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'resolved' }))
    confirm.mockRestore()
  })

  it('shows a clear inline error if resolved-alarm deletion fails', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const wrapper = mount(AlarmList, {
      props: {
        alarms: [createAlarm({ id: 'resolved', status: 'resolved', source: 'simulated' })],
        mode: 'ops',
        onAlarmDelete: async () => {
          throw new Error('operator access required')
        },
        allowSimulatedDeletion: true,
      },
    })

    await wrapper.get('.alarm-delete').trigger('click')

    expect(wrapper.get('[role="alert"]').text()).toContain('operator access required')
    expect(wrapper.get('[role="alert"]').text()).toContain('删除')
    vi.restoreAllMocks()
  })

  it('reports an empty alarm list without inventing an incident', () => {
    const wrapper = mount(AlarmList, { props: { alarms: [], mode: 'demo' } })
    expect(wrapper.text()).toContain('暂无告警记录')
    expect(wrapper.find('.alarm-row').exists()).toBe(false)
  })

  it('shows the Supabase error message and code when an alarm action is rejected', async () => {
    const wrapper = mount(AlarmList, {
      props: {
        alarms: [createAlarm()],
        mode: 'ops',
        onAlarmAction: async () => {
          throw {
            message: 'operator role required',
            code: '42501',
            details: 'User is not allowlisted',
          }
        },
      },
    })

    await wrapper.get('button').trigger('click')

    expect(wrapper.get('[role="alert"]').text()).toContain('operator role required')
    expect(wrapper.get('[role="alert"]').text()).toContain('42501')
    expect(wrapper.get('[role="alert"]').text()).toContain('User is not allowlisted')
  })

  it('keeps error codes and details when Supabase returns an Error subclass', async () => {
    const supabaseError = Object.assign(new Error('operator access required'), {
      code: '42501',
      details: 'User is not allowlisted',
      hint: 'Contact the administrator',
    })
    const wrapper = mount(AlarmList, {
      props: {
        alarms: [createAlarm()],
        mode: 'ops',
        onAlarmAction: async () => {
          throw supabaseError
        },
      },
    })

    await wrapper.get('button').trigger('click')

    expect(wrapper.get('[role="alert"]').text()).toContain('operator access required')
    expect(wrapper.get('[role="alert"]').text()).toContain('42501')
    expect(wrapper.get('[role="alert"]').text()).toContain('User is not allowlisted')
    expect(wrapper.get('[role="alert"]').text()).toContain('Contact the administrator')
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
