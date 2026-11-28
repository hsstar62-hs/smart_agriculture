import { supabase } from '../../lib/supabase/client'
import type { DevicePlacement, DeviceSensorChannel, Device, Greenhouse, GreenhouseZone } from '../dashboard/types'
import type { DevicePlacementRecord, GreenhouseModel } from './types'

type QueryResult<T> = { data: T | null; error: { message: string } | null }

function unwrap<T>(result: QueryResult<T>, missingMessage: string): T {
  if (result.error) throw new Error(result.error.message)
  if (result.data === null) throw new Error(missingMessage)
  return result.data
}

export async function loadGreenhouseModel(greenhouseId: string): Promise<GreenhouseModel> {
  const greenhouseResult = await supabase
    .from('greenhouses')
    .select('*')
    .eq('id', greenhouseId)
    .single()
  const greenhouse = unwrap<Greenhouse>(greenhouseResult, '未找到温室')

  const [zonesResult, devicesResult, placementsResult] = await Promise.all([
    supabase.from('greenhouse_zones').select('*').eq('greenhouse_id', greenhouseId)
      .order('display_order', { ascending: true }),
    supabase.from('devices').select('*').eq('greenhouse_id', greenhouseId).order('code'),
    supabase.from('device_placements').select('*').eq('greenhouse_id', greenhouseId),
  ])
  const zones = unwrap<GreenhouseZone[]>(zonesResult, '温室区域无法读取') ?? []
  const devices = unwrap<Device[]>(devicesResult, '温室设备无法读取') ?? []
  const placements = unwrap<DevicePlacement[]>(placementsResult, '设备点位无法读取') ?? []

  let sensorChannels: DeviceSensorChannel[] = []
  if (devices.length > 0) {
    const channelResult = await supabase
      .from('device_sensor_channels')
      .select('*')
      .in('device_id', devices.map(({ id }) => id))
      .order('channel_code', { ascending: true })
    sensorChannels = unwrap<DeviceSensorChannel[]>(channelResult, '传感器通道无法读取') ?? []
  }

  const zoneCodes = new Map(zones.map(({ id, code }) => [id, code]))
  const placementsWithZoneCode: DevicePlacementRecord[] = placements.map((placement) => ({
    ...placement,
    zone_code: placement.zone_id ? zoneCodes.get(placement.zone_id) ?? null : null,
  }))

  return {
    greenhouse,
    zones,
    devices,
    sensorChannels,
    placements: placementsWithZoneCode,
  }
}
