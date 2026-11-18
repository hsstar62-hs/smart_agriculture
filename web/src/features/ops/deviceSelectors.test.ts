import { describe, expect, it } from 'vitest'
import { createDevice } from '../../test/factories'
import { filterDevices } from './deviceSelectors'

const gateway = createDevice({
  id: 'gateway',
  code: 'GW-01',
  name: 'ZigBee 边缘网关',
  device_type: 'gateway',
  protocol: 'ethernet',
  hardware_model: 'ZigBee/IP Gateway',
  gateway_id: null,
  status: 'online',
})
const onlineNode = createDevice({
  id: 'node-1',
  code: 'STM32-T01',
  name: '空气温湿度节点',
  hardware_model: 'STM32 + SHT30',
  gateway_id: gateway.id,
  status: 'online',
})
const offlineNode = createDevice({
  id: 'node-2',
  code: 'STM32-T02',
  name: '土壤湿度节点',
  hardware_model: 'STM32 + SHT20',
  gateway_id: gateway.id,
  status: 'offline',
})
const devices = [gateway, onlineNode, offlineNode]

describe('filterDevices', () => {
  it('returns all devices for empty filters', () => {
    expect(filterDevices(devices, { query: '', type: 'all', status: 'all' })).toEqual(devices)
  })

  it('matches name, code and hardware model without case sensitivity', () => {
    expect(filterDevices(devices, { query: 'stm32-t01', type: 'all', status: 'all' })).toEqual([
      onlineNode,
    ])
    expect(filterDevices(devices, { query: '温湿度', type: 'all', status: 'all' })).toEqual([
      onlineNode,
    ])
    expect(filterDevices(devices, { query: 'sht20', type: 'all', status: 'all' })).toEqual([
      offlineNode,
    ])
  })

  it('returns no devices when the query does not match', () => {
    expect(filterDevices(devices, { query: 'unknown', type: 'all', status: 'all' })).toEqual([])
  })

  it('filters by device type and stored status', () => {
    expect(filterDevices(devices, { query: '', type: 'gateway', status: 'all' })).toEqual([gateway])
    expect(filterDevices(devices, { query: '', type: 'all', status: 'offline' })).toEqual([
      offlineNode,
    ])
  })

  it('combines query, type and status while preserving gateway references', () => {
    expect(
      filterDevices(devices, {
        query: 'stm32',
        type: 'sensor_node',
        status: 'offline',
      }),
    ).toEqual([offlineNode])
    expect(offlineNode.gateway_id).toBe(gateway.id)
  })
})
