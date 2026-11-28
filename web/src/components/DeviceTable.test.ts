import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createDevice } from '@/test/factories'
import DeviceTable from './DeviceTable.vue'

describe('DeviceTable', () => {
  it('distinguishes simulated device states from inventory-only devices', () => {
    const wrapper = mount(DeviceTable, {
      props: {
        devices: [
          createDevice({ id: 'simulated-offline', status: 'offline', status_source: 'simulated' }),
          createDevice({
            id: 'inventory-only',
            name: '备用采集节点',
            status_source: 'inventory',
            signal_strength_dbm: null,
            last_seen_at: null,
          }),
        ],
      },
      global: {
        stubs: {
          RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
        },
      },
    })

    expect(wrapper.find('table').exists()).toBe(true)
    expect(wrapper.text()).toContain('离线（模拟）')
    expect(wrapper.text()).toContain('未接入')
    expect(wrapper.text()).toContain('暂无记录')
    expect(wrapper.get('.device-table-wrap').element.scrollWidth).toBeGreaterThanOrEqual(0)
  })

  it('renders a clear empty state when the inventory is empty', () => {
    const wrapper = mount(DeviceTable, { props: { devices: [] } })
    expect(wrapper.text()).toContain('暂无设备记录')
    expect(wrapper.find('table').exists()).toBe(false)
  })
})
