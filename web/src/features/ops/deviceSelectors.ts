import type { Device } from '../dashboard/types'

export type DeviceTypeFilter = 'all' | Device['device_type']
export type DeviceStatusFilter = 'all' | Device['status'] | 'not_connected' | 'alarm'

export interface DeviceFilters {
  query: string
  type: DeviceTypeFilter
  status: DeviceStatusFilter
}

export function filterDevices(
  devices: Device[],
  filters: DeviceFilters,
  alarmDeviceIds: ReadonlySet<string> = new Set(),
): Device[] {
  const query = filters.query.trim().toLocaleLowerCase()

  return devices.filter((device) => {
    const matchesQuery =
      query.length === 0 ||
      [device.name, device.code, device.hardware_model].some((value) =>
        value.toLocaleLowerCase().includes(query),
      )
    const matchesType = filters.type === 'all' || device.device_type === filters.type
    const matchesStatus =
      filters.status === 'all' ||
      (filters.status === 'alarm'
        ? alarmDeviceIds.has(device.id)
        : filters.status === 'not_connected'
          ? device.status_source === 'inventory'
          : device.status_source !== 'inventory' && device.status === filters.status)

    return matchesQuery && matchesType && matchesStatus
  })
}
