import type {
  ActuatorType,
  Device,
  DeviceSensorChannel,
  GreenhouseZoneType,
} from '../dashboard/types'
import type {
  DevicePlacementInput,
  GreenhouseGeometryInput,
  GreenhouseLayoutInput,
  GreenhouseModel,
  GreenhouseZoneInput,
  LayoutIssue,
} from './types'

export const GREENHOUSE_GEOMETRY_LIMITS = {
  length_m: { min: 1, max: 500 },
  total_span_m: { min: 1, max: 50 },
  bed_count: { min: 1, max: 20 },
  bed_width_m: { min: 0.2, max: 3 },
  bed_height_m: { min: 0.01, max: 0.99 },
  rear_aisle_width_m: { min: 0.2, max: 5 },
  inter_bed_aisle_width_m: { min: 0.2, max: 2 },
  front_vent_reserve_width_m: { min: 0.1, max: 5 },
  rear_wall_height_m: { min: 1, max: 10 },
  front_eave_height_m: { min: 1, max: 10 },
  ridge_height_m: { min: 1, max: 15 },
  crop_canopy_height_m: { min: 0.2, max: 10 },
  plant_rows_per_bed: { min: 1, max: 8 },
  plant_row_spacing_m: { min: 0.1, max: 2 },
  plant_spacing_m: { min: 0.1, max: 2 },
} as const satisfies Partial<Record<keyof GreenhouseGeometryInput, { min: number; max: number }>>

const GEOMETRY_FIELDS: Array<keyof GreenhouseGeometryInput> = [
  'total_span_m', 'usable_width_m', 'length_m', 'bed_count', 'bed_width_m', 'bed_height_m',
  'rear_aisle_width_m', 'inter_bed_aisle_width_m', 'front_vent_reserve_width_m',
  'rear_wall_height_m', 'front_eave_height_m', 'ridge_height_m', 'crop_canopy_height_m',
  'plant_rows_per_bed', 'plant_row_spacing_m', 'plant_spacing_m', 'geometry_is_estimate',
]

function sameValue(left: unknown, right: unknown): boolean {
  if (typeof left === 'number' && typeof right === 'number') return Math.abs(left - right) <= 0.001
  return left === right
}

export function layoutMatchesModel(input: GreenhouseLayoutInput, model: GreenhouseModel): boolean {
  if (GEOMETRY_FIELDS.some((field) => !sameValue(input.geometry[field], model.greenhouse[field]))) return false

  const zones = new Map(model.zones.map((zone) => [zone.code, zone]))
  if (zones.size !== input.zones.length) return false
  for (const expected of input.zones) {
    const actual = zones.get(expected.code)
    if (!actual || !sameValue(expected.name, actual.name) || !sameValue(expected.zone_type, actual.zone_type) ||
      !sameValue(expected.display_order, actual.display_order) || !sameValue(expected.is_estimate, actual.is_estimate) ||
      !sameValue(expected.x_start_m, actual.x_start_m) || !sameValue(expected.y_start_m, actual.y_start_m) ||
      !sameValue(expected.length_m, actual.length_m) || !sameValue(expected.width_m, actual.width_m) ||
      !sameValue(expected.height_m, actual.height_m)) return false
  }

  const placements = new Map(model.placements.map((placement) => [placement.device_id, placement]))
  if (placements.size !== input.placements.length) return false
  for (const expected of input.placements) {
    const actual = placements.get(expected.device_id)
    if (!actual || actual.zone_code !== expected.zone_code) return false
    if ((['x_m', 'y_m', 'z_m'] as const).some((key) => !sameValue(expected[key], actual[key]))) return false
    if (actual.height_reference !== expected.height_reference || actual.position_source !== expected.position_source ||
      actual.placement_status !== expected.placement_status || actual.location_note !== expected.location_note) return false
  }
  return true
}

const SECTION_TYPES: GreenhouseZoneType[] = ['rear_aisle', 'bed', 'workway', 'vent_reserve']

function zone(
  geometry: GreenhouseGeometryInput,
  values: Omit<GreenhouseZoneInput, 'height_m' | 'is_estimate'>,
): GreenhouseZoneInput {
  return { ...values, height_m: geometry.ridge_height_m, is_estimate: true }
}

export function deriveDefaultZones(geometry: GreenhouseGeometryInput): GreenhouseZoneInput[] {
  const zones: GreenhouseZoneInput[] = []
  let displayOrder = 0

  zones.push(zone(geometry, {
    code: 'SERVICE-AREA',
    name: '设备服务区（后墙主通道内）',
    zone_type: 'service_area',
    x_start_m: 0,
    y_start_m: 0,
    length_m: Math.min(4, geometry.length_m),
    width_m: geometry.rear_aisle_width_m,
    display_order: displayOrder++,
  }))

  zones.push(zone(geometry, {
    code: 'REAR-AISLE',
    name: '后墙主通道',
    zone_type: 'rear_aisle',
    x_start_m: 0,
    y_start_m: 0,
    length_m: geometry.length_m,
    width_m: geometry.rear_aisle_width_m,
    display_order: displayOrder++,
  }))

  let y = geometry.rear_aisle_width_m
  for (let index = 1; index <= geometry.bed_count; index += 1) {
    const bedCode = `BED-${String(index).padStart(2, '0')}`
    zones.push(zone(geometry, {
      code: bedCode,
      name: `栽培垄 ${index}`,
      zone_type: 'bed',
      x_start_m: 0,
      y_start_m: y,
      length_m: geometry.length_m,
      width_m: geometry.bed_width_m,
      display_order: displayOrder++,
    }))
    y += geometry.bed_width_m

    if (index < geometry.bed_count) {
      zones.push(zone(geometry, {
        code: `WORKWAY-${String(index).padStart(2, '0')}`,
        name: `垄间作业道 ${index}`,
        zone_type: 'workway',
        x_start_m: 0,
        y_start_m: y,
        length_m: geometry.length_m,
        width_m: geometry.inter_bed_aisle_width_m,
        display_order: displayOrder++,
      }))
      y += geometry.inter_bed_aisle_width_m
    }
  }

  zones.push(zone(geometry, {
    code: 'FRONT-VENT-RESERVE',
    name: '前端放风预留区',
    zone_type: 'vent_reserve',
    x_start_m: 0,
    y_start_m: y,
    length_m: geometry.length_m,
    width_m: geometry.front_vent_reserve_width_m,
    display_order: displayOrder,
  }))

  return zones
}

function issue(field: string, code: string, message: string): LayoutIssue {
  return { field, code, message }
}

function isPositive(value: number): boolean {
  return Number.isFinite(value) && value > 0
}

function bedCenter(zoneInput: GreenhouseZoneInput): number {
  return zoneInput.y_start_m + zoneInput.width_m / 2
}

function unplaced(device: Device, source: 'auto' | 'manual' = 'auto'): DevicePlacementInput {
  const isActuator = device.device_type === 'actuator'
  return {
    device_id: device.id,
    zone_code: null,
    x_m: null,
    y_m: null,
    z_m: null,
    height_reference: isActuator ? 'ground' : 'bed_surface',
    position_source: source,
    placement_status: 'unplaced',
    location_note: '当前栽培布局没有适合的建议点位，请人工确认。',
  }
}

function bedNumber(code: string | null | undefined): number | null {
  const match = code?.match(/BED-(\d+)/i) ?? code?.match(/B(\d{2})/i)
  return match ? Number(match[1]) : null
}

function zoneByCode(zones: GreenhouseZoneInput[], code: string | null | undefined) {
  return code ? zones.find((item) => item.code === code) : undefined
}

function classifyActuator(type: string | null): ActuatorType | null {
  return type === 'irrigation_valve' || type === 'water_pump' || type === 'vent_drive' || type === 'circulation_fan'
    ? type
    : null
}

function automaticPlacement(
  device: Device,
  channels: Pick<DeviceSensorChannel, 'device_id' | 'metric'>[],
  geometry: GreenhouseGeometryInput,
  zones: GreenhouseZoneInput[],
  previous: DevicePlacementInput | undefined,
  climateIndex: number,
  climateCount: number,
): DevicePlacementInput {
  const beds = zones.filter((zoneInput) => zoneInput.zone_type === 'bed')
  const service = zoneByCode(zones, 'SERVICE-AREA')
  const frontReserve = zoneByCode(zones, 'FRONT-VENT-RESERVE')
  const deviceChannels = channels.filter((channel) => channel.device_id === device.id)
  const isRootSensor = deviceChannels.some(({ metric }) => metric === 'soil_moisture')
  const isCanopySensor = deviceChannels.some(({ metric }) =>
    metric === 'air_temperature' || metric === 'air_humidity' || metric === 'light_intensity',
  )

  if (device.device_type === 'gateway') {
    if (!service) return unplaced(device)
    return {
      device_id: device.id,
      zone_code: service.code,
      x_m: Math.min(0.5, service.length_m / 2),
      y_m: service.y_start_m + service.width_m / 2,
      z_m: Math.min(1.2, geometry.ridge_height_m - 0.2),
      height_reference: 'structure',
      position_source: 'auto',
      placement_status: 'proposed',
      location_note: '建议点位：后墙服务区；现场确认前无真实网关。',
    }
  }

  if (device.device_type === 'actuator') {
    const actuatorType = classifyActuator(device.actuator_type)
    if (actuatorType === 'water_pump') {
      if (!service) return unplaced(device)
      return {
        device_id: device.id,
        zone_code: service.code,
        x_m: Math.min(1.5, service.length_m / 2),
        y_m: service.y_start_m + service.width_m / 2,
        z_m: 0.4,
        height_reference: 'ground',
        position_source: 'auto',
        placement_status: 'proposed',
        location_note: '建议点位：后墙服务区；供水系统待现场确认。',
      }
    }
    if (actuatorType === 'vent_drive') {
      if (!frontReserve) return unplaced(device)
      const sideRatio = /(?:-E|EAST)$/i.test(device.code) ? 0.75 : 0.25
      return {
        device_id: device.id,
        zone_code: frontReserve.code,
        x_m: geometry.length_m * sideRatio,
        y_m: frontReserve.y_start_m + frontReserve.width_m / 2,
        z_m: Math.min(geometry.front_eave_height_m, frontReserve.height_m),
        height_reference: 'structure',
        position_source: 'auto',
        placement_status: 'proposed',
        location_note: '估算点位：前沿放风驱动，结构与型号待现场确认。',
      }
    }
    if (actuatorType === 'irrigation_valve' || actuatorType === 'circulation_fan') {
      const parsedBed = bedNumber(device.code) ?? bedNumber(previous?.zone_code)
      const deviceSequence = Number(device.code.match(/(\d{2})$/)?.[1] ?? 1)
      const bed = actuatorType === 'irrigation_valve'
        ? beds[(parsedBed ?? 1) - 1]
        : beds[(deviceSequence - 1) % Math.max(1, beds.length)]
      if (!bed || (actuatorType === 'irrigation_valve' && parsedBed !== null && parsedBed > beds.length)) {
        return unplaced(device)
      }
      const x = actuatorType === 'irrigation_valve'
        ? Math.min(1, geometry.length_m / 2)
        : geometry.length_m * (deviceSequence - 0.5) / 6
      const z = actuatorType === 'irrigation_valve'
        ? geometry.bed_height_m
        : Math.min(geometry.ridge_height_m - 0.2, geometry.crop_canopy_height_m + 0.6)
      return {
        device_id: device.id,
        zone_code: bed.code,
        x_m: x,
        y_m: bedCenter(bed),
        z_m: Math.max(0.01, z),
        height_reference: actuatorType === 'irrigation_valve' ? 'bed_surface' : 'structure',
        position_source: 'auto',
        placement_status: 'proposed',
        location_note: actuatorType === 'irrigation_valve'
          ? '建议点位：垄首灌溉阀；模拟设备，未接入执行回路。'
          : '估算点位：沿棚长分布的循环风机，高度/方向需现场验证。',
      }
    }
    return unplaced(device)
  }

  if (isRootSensor) {
    const parsedBed = bedNumber(device.code) ?? bedNumber(previous?.zone_code)
    const bed = beds[(parsedBed ?? 1) - 1]
    if (!bed || (parsedBed !== null && parsedBed > beds.length)) return unplaced(device)
    const east = /(?:-E|EAST)$/i.test(device.code)
    const x = geometry.length_m * (east ? 0.75 : 0.25)
    return {
      device_id: device.id,
      zone_code: bed.code,
      x_m: x,
      y_m: bedCenter(bed),
      z_m: geometry.bed_height_m,
      height_reference: 'bed_surface',
      position_source: 'auto',
      placement_status: 'proposed',
      location_note: '建议点位：对应垄内根区；浅、深通道约位于垄面下 5cm 和 15cm。',
    }
  }

  if (isCanopySensor) {
    if (beds.length === 0) return unplaced(device)
    const index = Math.min(climateIndex, Math.max(0, climateCount - 1))
    const ratio = climateCount <= 1 ? 0.5 : 0.16 + 0.68 * index / (climateCount - 1)
    const bedIndex = Math.min(beds.length - 1, Math.round(index * (beds.length - 1) / Math.max(1, climateCount - 1)))
    const bed = beds[bedIndex]
    return {
      device_id: device.id,
      zone_code: bed.code,
      x_m: geometry.length_m * ratio,
      y_m: bedCenter(bed),
      z_m: geometry.crop_canopy_height_m,
      height_reference: 'canopy',
      position_source: 'auto',
      placement_status: 'proposed',
      location_note: '建议点位：冠层环境点，空气通道避开直晒/风口，光照通道位于冠层顶部。',
    }
  }

  if (previous?.placement_status !== 'unplaced') {
    const oldZone = zoneByCode(zones, previous?.zone_code)
    if (oldZone && previous?.x_m !== null && previous?.x_m !== undefined
      && previous?.y_m !== null && previous?.y_m !== undefined
      && previous?.z_m !== null && previous?.z_m !== undefined
      && previous.x_m >= oldZone.x_start_m && previous.x_m <= oldZone.x_start_m + oldZone.length_m
      && previous.y_m >= oldZone.y_start_m && previous.y_m <= oldZone.y_start_m + oldZone.width_m
      && previous.z_m <= oldZone.height_m) {
      return { ...previous, position_source: 'auto' }
    }
  }
  return unplaced(device)
}

export function deriveDefaultDevicePlacements(
  input: GreenhouseLayoutInput,
  devices: Device[],
  channels: Pick<DeviceSensorChannel, 'device_id' | 'metric'>[],
  existing: DevicePlacementInput[],
): DevicePlacementInput[] {
  const existingById = new Map(existing.map((placementInput) => [placementInput.device_id, placementInput]))
  const draftById = new Map(input.placements.map((placementInput) => [placementInput.device_id, placementInput]))
  const canopyDevices = devices
    .filter((device) => channels.some((channel) => channel.device_id === device.id
      && (channel.metric === 'air_temperature' || channel.metric === 'air_humidity' || channel.metric === 'light_intensity')))
    .sort((a, b) => {
      const aX = existingById.get(a.id)?.x_m ?? Number.MAX_SAFE_INTEGER
      const bX = existingById.get(b.id)?.x_m ?? Number.MAX_SAFE_INTEGER
      return aX - bX || a.code.localeCompare(b.code)
    })
  const canopyIndex = new Map(canopyDevices.map((device, index) => [device.id, index]))

  return devices.map((device) => {
    const previous = existingById.get(device.id) ?? draftById.get(device.id)
    if (previous?.position_source === 'manual') return { ...previous }
    return automaticPlacement(
      device,
      channels,
      input.geometry,
      input.zones,
      previous,
      canopyIndex.get(device.id) ?? 0,
      canopyDevices.length,
    )
  })
}

export function validateGreenhouseLayout(input: GreenhouseLayoutInput): LayoutIssue[] {
  const issues: LayoutIssue[] = []
  const { geometry, zones, placements } = input
  const boundedFields = Object.entries(GREENHOUSE_GEOMETRY_LIMITS) as Array<[
    keyof GreenhouseGeometryInput,
    { min: number; max: number },
  ]>

  for (const [field, bounds] of boundedFields) {
    const value = geometry[field] as number
    if (!Number.isFinite(value)) {
      issues.push(issue(field, 'not_finite', '请输入有效的有限数值。'))
    } else if (value < bounds.min || value > bounds.max) {
      issues.push(issue(field, 'out_of_range', `数值必须在 ${bounds.min} 到 ${bounds.max} 之间。`))
    } else if ((field === 'bed_count' || field === 'plant_rows_per_bed') && !Number.isInteger(value)) {
      issues.push(issue(field, 'out_of_range', '该数值必须是整数。'))
    }
  }
  if (!Number.isFinite(geometry.usable_width_m)) {
    issues.push(issue('usable_width_m', 'not_finite', '请输入有效的有限数值。'))
  } else if (geometry.usable_width_m <= 0) {
    issues.push(issue('usable_width_m', 'out_of_range', '棚内净宽必须大于 0。'))
  }
  if (geometry.total_span_m < geometry.usable_width_m) {
    issues.push(issue('total_span_m', 'smaller_than_usable', '总跨度不能小于棚内净宽。'))
  }
  if (geometry.ridge_height_m < geometry.rear_wall_height_m
    || geometry.ridge_height_m < geometry.front_eave_height_m) {
    issues.push(issue('ridge_height_m', 'below_structure', '脊高不能低于后墙高或前沿高。'))
  }
  if (geometry.crop_canopy_height_m >= geometry.ridge_height_m) {
    issues.push(issue('crop_canopy_height_m', 'above_ridge', '作物冠層高度必须低于棚脊。'))
  }
  if (!geometry.geometry_is_estimate) {
    issues.push(issue('geometry_is_estimate', 'field_confirmation_required', '当前结构参数仍为估算值，不能标为现场测量。'))
  }

  const expectedWidth = geometry.rear_aisle_width_m
    + geometry.bed_count * geometry.bed_width_m
    + (geometry.bed_count - 1) * geometry.inter_bed_aisle_width_m
    + geometry.front_vent_reserve_width_m
  if (Number.isFinite(expectedWidth) && Number.isFinite(geometry.usable_width_m)
    && Math.abs(expectedWidth - geometry.usable_width_m) > 0.001) {
    issues.push(issue('usable_width_m', 'section_width_mismatch', '后墙主通道、栽培垄、垄间道和前端预留宽度之和必须等于棚内净宽。'))
  }

  const codes = new Set<string>()
  for (const currentZone of zones) {
    const prefix = `zones.${currentZone.code}`
    if (!currentZone.code.trim() || codes.has(currentZone.code)) {
      issues.push(issue(`${prefix}.code`, 'duplicate_zone_code', '区域编号不能为空且必须唯一。'))
    }
    codes.add(currentZone.code)
    if (!isPositive(currentZone.length_m) || !isPositive(currentZone.width_m) || !isPositive(currentZone.height_m)
      || !Number.isFinite(currentZone.x_start_m) || !Number.isFinite(currentZone.y_start_m)) {
      issues.push(issue(prefix, 'invalid_zone_dimensions', '区域坐标和尺寸必须是有效正数。'))
      continue
    }
    if (currentZone.x_start_m < 0 || currentZone.y_start_m < 0
      || currentZone.x_start_m + currentZone.length_m > geometry.length_m + 0.001
      || currentZone.y_start_m + currentZone.width_m > geometry.usable_width_m + 0.001
      || currentZone.height_m > geometry.ridge_height_m + 0.001) {
      issues.push(issue(prefix, 'zone_out_of_bounds', '区域必须完整位于温室尺寸范围内。'))
    }
  }

  const beds = zones.filter((zoneInput) => zoneInput.zone_type === 'bed')
  const workways = zones.filter((zoneInput) => zoneInput.zone_type === 'workway')
  const rearAisles = zones.filter((zoneInput) => zoneInput.zone_type === 'rear_aisle')
  const ventReserves = zones.filter((zoneInput) => zoneInput.zone_type === 'vent_reserve')
  const serviceAreas = zones.filter((zoneInput) => zoneInput.zone_type === 'service_area')
  if (beds.length !== geometry.bed_count) {
    issues.push(issue('zones.bed', 'bed_count_mismatch', '栽培垄区域数必须与垄数设置一致。'))
  }
  if (workways.length !== Math.max(0, geometry.bed_count - 1)) {
    issues.push(issue('zones.workway', 'workway_count_mismatch', '垄间作业道应位于相邻栽培垄之间。'))
  }
  if (rearAisles.length !== 1 || ventReserves.length !== 1 || serviceAreas.length !== 1) {
    issues.push(issue('zones', 'required_zone_missing', '布局必须包含后墙主通道、前端预留区和服务区。'))
  }
  if (beds.some((item) => Math.abs(item.width_m - geometry.bed_width_m) > 0.001)) {
    issues.push(issue('zones.bed', 'bed_width_mismatch', '栽培垄区域宽度必须与垄宽设置一致。'))
  }
  if (rearAisles.some((item) => Math.abs(item.width_m - geometry.rear_aisle_width_m) > 0.001)) {
    issues.push(issue('zones.rear_aisle', 'rear_aisle_width_mismatch', '后墙主通道区域宽度与设置不一致。'))
  }
  if (workways.some((item) => Math.abs(item.width_m - geometry.inter_bed_aisle_width_m) > 0.001)) {
    issues.push(issue('zones.workway', 'workway_width_mismatch', '垄间作业道宽度与设置不一致。'))
  }
  if (ventReserves.some((item) => Math.abs(item.width_m - geometry.front_vent_reserve_width_m) > 0.001)) {
    issues.push(issue('zones.vent_reserve', 'vent_reserve_width_mismatch', '前端预留区域宽度与设置不一致。'))
  }

  const orderedSections = zones
    .filter((zoneInput) => SECTION_TYPES.includes(zoneInput.zone_type))
    .sort((a, b) => a.y_start_m - b.y_start_m)
  let expectedY = 0
  let totalSectionWidth = 0
  for (const section of orderedSections) {
    if (Math.abs(section.y_start_m - expectedY) > 0.001) {
      issues.push(issue(`zones.${section.code}.y_start_m`, 'section_gap_or_overlap', '种植区与通道必须从后墙向前连续排列，不得重叠或留缝。'))
      break
    }
    expectedY += section.width_m
    totalSectionWidth += section.width_m
  }
  if (orderedSections.length > 0 && Math.abs(totalSectionWidth - geometry.usable_width_m) > 0.001) {
    issues.push(issue('zones', 'section_width_mismatch', '功能区域宽度之和必须等于棚内净宽。'))
  }

  const placementIds = new Set<string>()
  const zoneByName = new Map(zones.map((zoneInput) => [zoneInput.code, zoneInput]))
  for (const currentPlacement of placements) {
    const field = `placements.${currentPlacement.device_id}`
    if (!currentPlacement.device_id || placementIds.has(currentPlacement.device_id)) {
      issues.push(issue(field, 'duplicate_device_placement', '每个设备只能有一条位置记录。'))
    }
    placementIds.add(currentPlacement.device_id)
    const hasCoordinates = currentPlacement.x_m !== null && currentPlacement.y_m !== null && currentPlacement.z_m !== null
    if (currentPlacement.placement_status === 'unplaced') {
      if (currentPlacement.zone_code !== null || hasCoordinates) {
        issues.push(issue(field, 'unplaced_has_coordinates', '待布点设备不能保留区域或坐标。'))
      }
      continue
    }
    if (!currentPlacement.zone_code || !hasCoordinates) {
      issues.push(issue(field, 'placement_coordinates_required', '已布点设备必须选择区域并填写完整坐标。'))
      continue
    }
    const targetZone = zoneByName.get(currentPlacement.zone_code)
    if (!targetZone || ![currentPlacement.x_m, currentPlacement.y_m, currentPlacement.z_m].every(Number.isFinite)) {
      issues.push(issue(field, 'invalid_placement', '设备点位必须关联有效区域并使用有限坐标。'))
      continue
    }
    if (currentPlacement.x_m! < targetZone.x_start_m
      || currentPlacement.x_m! > targetZone.x_start_m + targetZone.length_m
      || currentPlacement.y_m! < targetZone.y_start_m
      || currentPlacement.y_m! > targetZone.y_start_m + targetZone.width_m
      || currentPlacement.z_m! < 0 || currentPlacement.z_m! > targetZone.height_m) {
      issues.push(issue(field, 'outside_zone', '设备点位必须位于关联区域的三维范围内。'))
    }
  }

  return issues
}
