import type { Page } from '@playwright/test'

export async function installPublicDemoFixture(page: Page): Promise<void> {
  const greenhouseId = 'greenhouse-public-demo-e2e'
  const gatewayId = 'gateway-public-demo-e2e'
  const sensorId = 'sensor-public-demo-e2e'
  const now = Date.now()
  const recordedAt = (hoursAgo: number) => new Date(now - hoursAgo * 60 * 60 * 1000).toISOString()
  const greenhouse = {
    id: greenhouseId,
    code: 'YC-TOMATO-01',
    name: '运城番茄示范温室',
    province: '山西省',
    city: '运城市',
    crop: '番茄',
    area_m2: 1200,
    responsible_person: '演示值守员',
    created_at: recordedAt(24 * 30),
    is_demo: true,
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
    updated_at: recordedAt(0),
  }
  const devices = [
    {
      id: gatewayId,
      greenhouse_id: greenhouseId,
      code: 'GW-01',
      name: 'ZigBee 边缘网关',
      device_type: 'gateway',
      actuator_type: null,
      protocol: 'ethernet',
      hardware_model: 'ZigBee/IP Gateway',
      gateway_id: null,
      status: 'online',
      status_source: 'simulated',
      signal_strength_dbm: null,
      last_seen_at: recordedAt(0.01),
      created_at: recordedAt(24 * 30),
    },
    {
      id: sensorId,
      greenhouse_id: greenhouseId,
      code: 'STM32-T01',
      name: '空气温湿度节点',
      device_type: 'sensor_node',
      actuator_type: null,
      protocol: 'zigbee',
      hardware_model: 'STM32 + SHT30',
      gateway_id: gatewayId,
      status: 'online',
      status_source: 'simulated',
      signal_strength_dbm: -51,
      last_seen_at: recordedAt(0.01),
      created_at: recordedAt(24 * 30),
    },
  ]
  const readings = [
    ['air_temperature', 24.6, '°C'],
    ['air_humidity', 67.2, '%'],
    ['soil_moisture', 38.4, '%'],
    ['light_intensity', 18_200, 'lx'],
  ].flatMap(([metric, value, unit]) =>
    [6, 3, 0.5].map((hoursAgo, index) => ({
      id: `reading-public-${metric}-${index}`,
      device_id: sensorId,
      metric,
      value: Number(value) - index * (metric === 'light_intensity' ? 500 : 0.4),
      unit,
      recorded_at: recordedAt(hoursAgo),
      received_at: recordedAt(hoursAgo),
      quality: 'good',
      ingest_source: 'simulated',
    })),
  )

  await page.route('**/rest/v1/**', async (route) => {
    const request = route.request()
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,OPTIONS',
      'access-control-allow-headers': '*',
    }
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers })
      return
    }

    const table = new URL(request.url()).pathname.split('/').at(-1)
    const body = table === 'greenhouses'
      ? request.headers().accept?.includes('application/vnd.pgrst.object+json')
        ? greenhouse
        : [greenhouse]
      : table === 'devices'
        ? devices
        : table === 'sensor_readings'
          ? readings
          : []
    await route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(body) })
  })
}
