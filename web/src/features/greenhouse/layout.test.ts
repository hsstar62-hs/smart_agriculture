import { describe, expect, it } from 'vitest'
import { createDevice } from '../../test/factories'
import type { DevicePlacementInput, GreenhouseGeometryInput, GreenhouseLayoutInput } from './types'
import { deriveDefaultDevicePlacements, deriveDefaultZones, validateGreenhouseLayout } from './layout'

const initialGeometry: GreenhouseGeometryInput = {
  total_span_m: 9,
  usable_width_m: 8.2,
  length_m: 80,
  bed_count: 6,
  bed_width_m: 0.7,
  bed_height_m: 0.15,
  rear_aisle_width_m: 1.2,
  inter_bed_aisle_width_m: 0.5,
  front_vent_reserve_width_m: 0.3,
  rear_wall_height_m: 3,
  front_eave_height_m: 1.5,
  ridge_height_m: 5.3,
  crop_canopy_height_m: 1.8,
  plant_rows_per_bed: 2,
  plant_row_spacing_m: 0.4,
  plant_spacing_m: 0.3,
  geometry_is_estimate: true,
}

function layoutFor(geometry = initialGeometry): GreenhouseLayoutInput {
  return { geometry, zones: deriveDefaultZones(geometry), placements: [] }
}

function placement(overrides: Partial<DevicePlacementInput> = {}): DevicePlacementInput {
  return {
    device_id: 'device-1',
    zone_code: 'BED-01',
    x_m: 20,
    y_m: 1.55,
    z_m: 0.15,
    height_reference: 'bed_surface',
    position_source: 'auto',
    placement_status: 'proposed',
    location_note: '建议点位',
    ...overrides,
  }
}

describe('deriveDefaultZones', () => {
  it('builds the accepted six-bed 8.2m section from rear wall to vent reserve', () => {
    const zones = deriveDefaultZones(initialGeometry)
    const functional = zones.filter(({ zone_type }) => zone_type !== 'service_area')

    expect(zones.filter(({ zone_type }) => zone_type === 'bed')).toHaveLength(6)
    expect(zones.filter(({ zone_type }) => zone_type === 'workway')).toHaveLength(5)
    expect(functional.reduce((total, zone) => total + zone.width_m, 0)).toBeCloseTo(8.2)
    expect(functional[0]).toMatchObject({ code: 'REAR-AISLE', y_start_m: 0, width_m: 1.2 })
    expect(functional.at(-1)).toMatchObject({ code: 'FRONT-VENT-RESERVE', y_start_m: 7.9, width_m: 0.3 })
    expect(zones.find(({ code }) => code === 'SERVICE-AREA')).toMatchObject({
      x_start_m: 0,
      length_m: 4,
      y_start_m: 0,
      width_m: 1.2,
    })
  })

  it('recalculates bed and aisle positions after valid geometry changes', () => {
    const geometry = { ...initialGeometry, bed_count: 5, front_vent_reserve_width_m: 1.5 }
    const zones = deriveDefaultZones(geometry)

    expect(zones.filter(({ zone_type }) => zone_type === 'bed')).toHaveLength(5)
    expect(zones.filter(({ zone_type }) => zone_type === 'workway')).toHaveLength(4)
    expect(zones.find(({ code }) => code === 'FRONT-VENT-RESERVE')).toMatchObject({
      y_start_m: 6.7,
      width_m: 1.5,
    })
    expect(validateGreenhouseLayout({ geometry, zones, placements: [] })).toEqual([])
  })
})

describe('validateGreenhouseLayout', () => {
  it('accepts the initial greenhouse dimensions and derived zones', () => {
    expect(validateGreenhouseLayout(layoutFor())).toEqual([])
  })

  it.each([
    ['length_m', 501],
    ['total_span_m', 50.1],
    ['bed_count', 21],
    ['bed_width_m', 3.1],
    ['bed_height_m', 1],
    ['rear_aisle_width_m', 5.1],
    ['inter_bed_aisle_width_m', 2.1],
    ['front_vent_reserve_width_m', 5.1],
    ['rear_wall_height_m', 10.1],
    ['front_eave_height_m', 10.1],
    ['ridge_height_m', 15.1],
    ['crop_canopy_height_m', 10.1],
    ['plant_rows_per_bed', 9],
    ['plant_row_spacing_m', 2.1],
    ['plant_spacing_m', 2.1],
    ['bed_width_m', 0.1],
    ['rear_aisle_width_m', 0.1],
    ['inter_bed_aisle_width_m', 0.1],
    ['front_vent_reserve_width_m', 0.05],
    ['rear_wall_height_m', 0.5],
    ['front_eave_height_m', 0.5],
    ['ridge_height_m', 0.5],
    ['crop_canopy_height_m', 0.1],
    ['plant_row_spacing_m', 0.05],
    ['plant_spacing_m', 0.05],
  ] as Array<[keyof GreenhouseGeometryInput, number]>)('rejects editor-out-of-range %s=%s values', (field, value) => {
    const issues = validateGreenhouseLayout(layoutFor({ ...initialGeometry, [field]: value }))

    expect(issues).toContainEqual(expect.objectContaining({ field, code: 'out_of_range' }))
  })

  it('rejects invalid numeric, height, and combined-width values with stable field codes', () => {
    const invalid = layoutFor({
      ...initialGeometry,
      length_m: Number.NaN,
      bed_height_m: 0,
      ridge_height_m: 1,
      front_vent_reserve_width_m: 0.4,
    })
    const issues = validateGreenhouseLayout(invalid)

    expect(issues.map(({ field, code }) => `${field}:${code}`)).toEqual(
      expect.arrayContaining([
        'length_m:not_finite',
        'bed_height_m:out_of_range',
        'ridge_height_m:below_structure',
        'usable_width_m:section_width_mismatch',
      ]),
    )
  })

  it('rejects zones whose width or sequence no longer matches the editable dimensions', () => {
    const layout = layoutFor()
    const changedZones = layout.zones.map((zone) =>
      zone.code === 'BED-01' ? { ...zone, width_m: 0.8 } : zone,
    )
    const issues = validateGreenhouseLayout({ ...layout, zones: changedZones })

    expect(issues.map(({ code }) => code)).toEqual(
      expect.arrayContaining(['bed_width_mismatch', 'section_width_mismatch']),
    )
  })

  it('rejects an out-of-zone device point and accepts an explicit unplaced device', () => {
    const invalid = layoutFor()
    invalid.placements = [placement({ x_m: 81 })]
    expect(validateGreenhouseLayout(invalid)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'placements.device-1', code: 'outside_zone' }),
      ]),
    )

    invalid.placements = [placement({
      zone_code: null,
      x_m: null,
      y_m: null,
      z_m: null,
      placement_status: 'unplaced',
    })]
    expect(validateGreenhouseLayout(invalid)).toEqual([])
  })

  it('does not mutate the caller layout while reporting an invalid manual point', () => {
    const input = layoutFor()
    input.placements = [placement({ position_source: 'manual', y_m: 7.95 })]
    const before = structuredClone(input)

    expect(validateGreenhouseLayout(input)).not.toEqual([])
    expect(input).toEqual(before)
  })
})

describe('deriveDefaultDevicePlacements', () => {
  it('keeps manual positions, recalculates automatic points, and marks removed-bed assets unplaced', () => {
    const geometry = { ...initialGeometry, bed_count: 5, front_vent_reserve_width_m: 1.5 }
    const layout = layoutFor(geometry)
    const gateway = createDevice({ id: 'gateway', code: 'GW-01', device_type: 'gateway' })
    const removedBedSensor = createDevice({
      id: 'root-bed-six',
      code: 'SIM-ROOT-B06-E',
      name: '栽培垄 6 根区东点模拟节点',
    })
    const removedBedValve = createDevice({
      id: 'valve-bed-six',
      code: 'SIM-VALVE-B06',
      device_type: 'actuator',
      actuator_type: 'irrigation_valve',
    })
    const existing = [
      placement({ device_id: gateway.id, zone_code: 'SERVICE-AREA', x_m: 0.5, y_m: 0.6, z_m: 1.2,
        height_reference: 'structure', position_source: 'manual' }),
      placement({ device_id: removedBedSensor.id, zone_code: 'BED-06', x_m: 60, y_m: 7.55,
        height_reference: 'bed_surface' }),
      placement({ device_id: removedBedValve.id, zone_code: 'BED-06', x_m: 1, y_m: 7.55,
        height_reference: 'bed_surface' }),
    ]
    const rootChannels = [
      { device_id: removedBedSensor.id, metric: 'soil_moisture' as const },
    ]
    const result = deriveDefaultDevicePlacements(layout, [gateway, removedBedSensor, removedBedValve], rootChannels, existing)

    expect(result.find(({ device_id }) => device_id === gateway.id)).toEqual(existing[0])
    expect(result.find(({ device_id }) => device_id === removedBedSensor.id)).toMatchObject({
      zone_code: null,
      x_m: null,
      y_m: null,
      z_m: null,
      placement_status: 'unplaced',
    })
    expect(result.find(({ device_id }) => device_id === removedBedValve.id)).toMatchObject({
      zone_code: null,
      placement_status: 'unplaced',
    })
  })
})
