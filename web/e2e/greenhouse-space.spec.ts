import { expect, test, type Page } from '@playwright/test'
import * as THREE from 'three'

const greenhouseId = 'greenhouse-e2e'
const greenhouse = {
  id: greenhouseId, code: 'YC-TOMATO-01', name: '运城番茄示范温室',
  province: '山西省', city: '运城市', crop: '番茄', area_m2: 656, responsible_person: '郝帅',
  created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z', is_demo: true,
  total_span_m: 9, usable_width_m: 8.2, length_m: 80, bed_count: 6, bed_width_m: 0.7,
  bed_height_m: 0.15, rear_aisle_width_m: 1.2, inter_bed_aisle_width_m: 0.5,
  front_vent_reserve_width_m: 0.3, rear_wall_height_m: 3, front_eave_height_m: 1.5,
  ridge_height_m: 5.3, crop_canopy_height_m: 1.8, plant_rows_per_bed: 2,
  plant_row_spacing_m: 0.4, plant_spacing_m: 0.3, geometry_is_estimate: true,
}

const zones = [
  { code: 'SERVICE-AREA', name: '设备服务区（后墙主通道内）', zone_type: 'service_area', x_start_m: 0, y_start_m: 0, length_m: 4, width_m: 1.2, display_order: 0 },
  { code: 'REAR-AISLE', name: '后墙主通道', zone_type: 'rear_aisle', x_start_m: 0, y_start_m: 0, length_m: 80, width_m: 1.2, display_order: 1 },
  ...Array.from({ length: 6 }, (_, index) => ({
    code: 'BED-' + String(index + 1).padStart(2, '0'), name: '栽培垄 ' + (index + 1),
    zone_type: 'bed', x_start_m: 0, y_start_m: 1.2 + index * 1.2, length_m: 80,
    width_m: 0.7, display_order: 10 + index * 2,
  })),
  ...Array.from({ length: 5 }, (_, index) => ({
    code: 'WORKWAY-' + String(index + 1).padStart(2, '0'), name: '垄间作业道 ' + (index + 1),
    zone_type: 'workway', x_start_m: 0, y_start_m: 1.9 + index * 1.2, length_m: 80,
    width_m: 0.5, display_order: 11 + index * 2,
  })),
  { code: 'FRONT-VENT-RESERVE', name: '前端放风预留区', zone_type: 'vent_reserve', x_start_m: 0, y_start_m: 7.9, length_m: 80, width_m: 0.3, display_order: 30 },
].map((zone, index) => ({
  ...zone, id: 'zone-' + zone.code.toLowerCase(), greenhouse_id: greenhouseId, height_m: 5.3,
  is_estimate: true, created_at: '2026-01-01T00:00:00.000Z', display_order: zone.display_order ?? index,
}))

const devices = [
  { id: 'gateway-1', greenhouse_id: greenhouseId, code: 'GW-01', name: '后墙服务区 ZigBee 网关模拟设备', device_type: 'gateway', actuator_type: null, protocol: 'ethernet', hardware_model: 'TI CC2530 协调器 + 以太网网关（方案参考）', gateway_id: null, status: 'maintenance', status_source: 'inventory', signal_strength_dbm: null, last_seen_at: null, created_at: '2026-01-01T00:00:00.000Z' },
  { id: 'soil-1', greenhouse_id: greenhouseId, code: 'STM32-B01', name: '1号垄西段根区模拟节点', device_type: 'sensor_node', actuator_type: null, protocol: 'zigbee', hardware_model: 'STM32F103C8T6 + SEN0193 ×2（方案参考）', gateway_id: 'gateway-1', status: 'maintenance', status_source: 'inventory', signal_strength_dbm: null, last_seen_at: null, created_at: '2026-01-01T00:00:00.000Z' },
  { id: 'climate-1', greenhouse_id: greenhouseId, code: 'STM32-T01', name: '西段冠层环境模拟节点', device_type: 'sensor_node', actuator_type: null, protocol: 'zigbee', hardware_model: 'STM32F103C8T6 + SHT30 + BH1750FVI（方案参考）', gateway_id: 'gateway-1', status: 'maintenance', status_source: 'inventory', signal_strength_dbm: null, last_seen_at: null, created_at: '2026-01-01T00:00:00.000Z' },
  { id: 'valve-1', greenhouse_id: greenhouseId, code: 'ACT-IRR-B01', name: '1号垄灌溉阀模拟设备', device_type: 'actuator', actuator_type: 'irrigation_valve', protocol: 'zigbee', hardware_model: 'DN20 / 24V 常闭电磁阀（规格估算）', gateway_id: 'gateway-1', status: 'maintenance', status_source: 'inventory', signal_strength_dbm: null, last_seen_at: null, created_at: '2026-01-01T00:00:00.000Z' },
]
const deviceIds = new Set(devices.map(({ id }) => id))
const bedZoneId = 'zone-bed-01'
const placements = [
  { device_id: 'gateway-1', greenhouse_id: greenhouseId, zone_id: 'zone-service-area', x_m: 0.5, y_m: 0.6, z_m: 1.2, height_reference: 'structure', position_source: 'auto', placement_status: 'proposed', location_note: '后墙服务区建议点', updated_at: greenhouse.updated_at },
  { device_id: 'soil-1', greenhouse_id: greenhouseId, zone_id: bedZoneId, x_m: 20, y_m: 1.55, z_m: 0.15, height_reference: 'bed_surface', position_source: 'auto', placement_status: 'proposed', location_note: '垄内根区建议点', updated_at: greenhouse.updated_at },
  { device_id: 'climate-1', greenhouse_id: greenhouseId, zone_id: bedZoneId, x_m: 13, y_m: 1.55, z_m: 1.8, height_reference: 'canopy', position_source: 'auto', placement_status: 'proposed', location_note: '冠层环境建议点', updated_at: greenhouse.updated_at },
  { device_id: 'valve-1', greenhouse_id: greenhouseId, zone_id: bedZoneId, x_m: 1, y_m: 1.55, z_m: 0.15, height_reference: 'bed_surface', position_source: 'auto', placement_status: 'proposed', location_note: '垄首灌溉阀建议点', updated_at: greenhouse.updated_at },
]
const channels = [
  { id: 'channel-soil', device_id: 'soil-1', channel_code: 'root-shallow', metric: 'soil_moisture', unit: '%', offset_x_m: 0, offset_y_m: 0, offset_z_m: -0.05, height_reference: 'root_depth', created_at: greenhouse.created_at },
  { id: 'channel-temperature', device_id: 'climate-1', channel_code: 'air-temperature', metric: 'air_temperature', unit: '°C', offset_x_m: 0, offset_y_m: 0, offset_z_m: 0, height_reference: 'canopy_air', created_at: greenhouse.created_at },
  { id: 'channel-humidity', device_id: 'climate-1', channel_code: 'air-humidity', metric: 'air_humidity', unit: '%', offset_x_m: 0, offset_y_m: 0, offset_z_m: 0, height_reference: 'canopy_air', created_at: greenhouse.created_at },
  { id: 'channel-light', device_id: 'climate-1', channel_code: 'canopy-light', metric: 'light_intensity', unit: 'lx', offset_x_m: 0, offset_y_m: 0, offset_z_m: 0, height_reference: 'canopy_top', created_at: greenhouse.created_at },
]

type SavedLayout = {
  geometry: Record<string, number | boolean>
  zones: Array<{
    code: string
    name: string
    zone_type: string
    x_start_m: number
    y_start_m: number
    length_m: number
    width_m: number
    height_m: number
    display_order: number
    is_estimate: boolean
  }>
  placements: Array<{
    device_id: string
    zone_code: string | null
    x_m: number | null
    y_m: number | null
    z_m: number | null
    height_reference: string
    position_source: string
    placement_status: string
    location_note: string
  }>
}

function projectClimateMarker(bounds: { x: number; y: number; width: number; height: number }) {
  const target = new THREE.Vector3(40, 5.3 * 0.48, 9 / 2)
  const radius = Math.hypot(80, 9, 5.3) / 2
  const distance = radius / Math.sin(THREE.MathUtils.degToRad(36 / 2)) * 0.85
  const direction = new THREE.Vector3(0.62, 0.67, 0.42).normalize()
  const camera = new THREE.PerspectiveCamera(36, bounds.width / bounds.height, 0.1, 320)
  camera.position.copy(target).addScaledVector(direction, distance)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  const position = new THREE.Vector3(40, 1.8, (9 - 8.2) / 2 + 1.55).project(camera)
  return {
    x: bounds.x + (position.x + 1) * bounds.width / 2,
    y: bounds.y + (1 - position.y) * bounds.height / 2,
  }
}

async function installSimulationFixture(page: Page) {
  await page.addInitScript(() => {
    const expiresAt = Math.floor(Date.now() / 1000) + 3600
    const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
    const token = [encode({ alg: 'HS256', typ: 'JWT' }), encode({ aud: 'authenticated', exp: expiresAt, sub: '00000000-0000-4000-8000-000000000001' }), 'e2e-signature'].join('.')
    const session = JSON.stringify({
      access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: expiresAt,
      refresh_token: 'e2e-refresh-token',
      user: {
        id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated',
        email: 'ops-e2e@example.test', app_metadata: { provider: 'email', providers: ['email'] },
        user_metadata: {}, created_at: '2026-01-01T00:00:00.000Z',
      },
    })
    localStorage.setItem('sb-127-auth-token', session)
    localStorage.setItem('sb-ebsxgelffzaykdizmnnt-auth-token', session)
  })

  const externalRequests: string[] = []
  const mqttRequests: string[] = []
  const mqttHealthChecks: string[] = []
  const layoutWrites: unknown[] = []
  const simulationWrites: unknown[] = []
  let persistedSimulationReadings: Array<Record<string, unknown>> = []
  let persistedDevices = devices.slice()
  let persistedLayout: SavedLayout | null = null
  let modelReads = 0
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
      externalRequests.push(url.origin)
      await route.abort()
      return
    }
    if (url.pathname === '/api/mqtt/healthz') {
      mqttHealthChecks.push(url.pathname)
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        status: 'ok', brokerConnected: false, ingestDegraded: false,
        startedAt: '2026-01-01T00:00:00.000Z', lastMessageAt: null,
        lastMessageDeviceCode: null, acceptedCount: 0, rejectedCount: 0,
      }) })
      return
    }
    if (url.pathname.startsWith('/api/mqtt/')) {
      mqttRequests.push(url.pathname)
      await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'MQTT commands are disabled in simulation' }) })
      return
    }
    if (!url.pathname.includes('/rest/v1/')) {
      await route.continue()
      return
    }
    const request = route.request()
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': '*' } })
      return
    }
    const table = url.pathname.split('/').at(-1)
    if (url.pathname.includes('/rest/v1/rpc/')) {
      if (url.pathname.endsWith('/rpc/ops_job') || url.pathname.endsWith('/rpc/ops_drill_feed') || url.pathname.endsWith('/rpc/ops_roster')) {
      const answer = url.pathname.endsWith('/ops_job') ? 'admin' : url.pathname.endsWith('/ops_roster') ? [{id:'33333333-3333-4333-8333-333333333333',requested:'grower'}] : []
      return route.fulfill({status:200,json:answer,headers:{'access-control-allow-origin':'*'}})
    }
    if (url.pathname.endsWith('/rpc/current_user_is_operator')) {
        await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: 'true' })
        return
      }
      if (url.pathname.endsWith('/rpc/current_user_is_operator_admin')) {
        await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: 'false' })
        return
      }
      const payload = request.postDataJSON() as { p_layout?: SavedLayout; p_snapshot?: { simulated_at: string; readings: Array<Record<string, unknown>>; device_states: Array<{ device_id: string; status: string; last_seen_at: string }> } }
      if (url.pathname.endsWith('/save_demo_greenhouse_layout')) {
        layoutWrites.push(payload)
        persistedLayout = payload.p_layout ?? null
        await route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' }, body: '' })
      } else {
        simulationWrites.push(payload)
        const snapshot = payload.p_snapshot
        persistedSimulationReadings = (snapshot?.readings ?? []).map((reading, index) => ({
          ...reading,
          id: `simulated-reading-${index}`,
          greenhouse_id: greenhouseId,
          ingest_source: 'simulated',
        }))
        persistedDevices = persistedDevices.map((device) => {
          const state = snapshot?.device_states.find(({ device_id }) => device_id === device.id)
          return state ? { ...device, status: state.status, status_source: 'simulated', last_seen_at: state.last_seen_at } : device
        })
        await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(persistedSimulationReadings.length) })
      }
      return
    }
    const body = table === 'greenhouses'
      ? (() => {
          modelReads += 1
          const savedGreenhouse = persistedLayout
            ? {
                ...greenhouse,
                ...persistedLayout.geometry,
                area_m2: Number(persistedLayout.geometry.usable_width_m) * Number(persistedLayout.geometry.length_m),
              }
            : greenhouse
          return request.headers().accept?.includes('application/vnd.pgrst.object+json') ? savedGreenhouse : [savedGreenhouse]
        })()
      : table === 'greenhouse_zones' ? persistedLayout
        ? persistedLayout.zones.map((zone, index) => ({
            ...zone,
            id: 'saved-' + zone.code.toLowerCase(),
            greenhouse_id: greenhouseId,
            created_at: greenhouse.created_at,
            display_order: zone.display_order ?? index,
          }))
        : zones
        : table === 'devices' ? persistedDevices
          : table === 'device_placements' ? persistedLayout
            ? persistedLayout.placements.map((placement) => ({
                ...placement,
                greenhouse_id: greenhouseId,
                zone_id: placement.zone_code ? 'saved-' + placement.zone_code.toLowerCase() : null,
                updated_at: greenhouse.updated_at,
              }))
            : placements
            : table === 'device_sensor_channels' ? channels.filter(({ device_id }) => deviceIds.has(device_id))
              : table === 'sensor_readings' ? persistedSimulationReadings
              : []
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) })
  })
  return { externalRequests, mqttRequests, mqttHealthChecks, layoutWrites, simulationWrites, simulatedReadings: () => persistedSimulationReadings, modelReads: () => modelReads, pageErrors, consoleErrors }
}

async function getCanvasPixelStats(page: Page) {
  const png = await page.getByTestId('greenhouse-canvas').screenshot()
  return page.evaluate(async (pngBytes) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(pngBytes)], { type: 'image/png' }))
    const sampleCanvas = document.createElement('canvas')
    sampleCanvas.width = image.width
    sampleCanvas.height = image.height
    const context = sampleCanvas.getContext('2d')
    if (!context) throw new Error('2D canvas unavailable for screenshot pixel verification')
    context.drawImage(image, 0, 0)
    const pixels = context.getImageData(0, 0, image.width, image.height).data
    const step = Math.max(1, Math.floor(Math.min(image.width, image.height) / 36))
    const colors = new Set<string>()
    let sampled = 0
    for (let y = 0; y < image.height; y += step) {
      for (let x = 0; x < image.width; x += step) {
        const offset = (y * image.width + x) * 4
        colors.add(pixels[offset] + ',' + pixels[offset + 1] + ',' + pixels[offset + 2])
        sampled += 1
      }
    }
    return { width: image.width, height: image.height, sampled, uniqueColors: colors.size }
  }, Array.from(png))
}

test('desktop greenhouse workbench saves spatial data and persists an explicitly uploaded simulation', async ({ page }, testInfo) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 1440, height: 1000 })
  const fixture = await installSimulationFixture(page)
  await page.goto('/ops/greenhouse')

  await expect(page.getByRole('heading', { name: '番茄温室模型' })).toBeVisible()
  await expect(page.locator('.ops-current-title')).toHaveText('温室空间')
  await expect(page.getByText('模拟数据', { exact: true })).toBeVisible()
  await expect(page.getByLabel('棚内净宽（米）')).toHaveText('8.20 m')
  await expect(page.getByLabel('可旋转缩放的番茄温室三维模型')).toBeVisible()
  const sceneDiagnostic = await page.getByTestId('greenhouse-canvas').getAttribute('data-scene-error')
  expect(sceneDiagnostic).toBeNull()
  const canvas = await page.getByTestId('greenhouse-canvas').evaluate((element) => {
    const el = element as HTMLCanvasElement
    return { width: el.width, height: el.height, context: Boolean(el.getContext('webgl2') ?? el.getContext('webgl')) }
  })
  expect(canvas.width).toBeGreaterThan(100)
  expect(canvas.height).toBeGreaterThan(100)
  expect(canvas.context).toBe(true)
  const desktopPixels = await getCanvasPixelStats(page)
  expect(desktopPixels.sampled).toBeGreaterThan(100)
  expect(desktopPixels.uniqueColors).toBeGreaterThan(8)
  await page.getByTestId('greenhouse-canvas').screenshot({ path: testInfo.outputPath('greenhouse-canvas.png') })

  const canvasBounds = await page.getByTestId('greenhouse-canvas').boundingBox()
  if (!canvasBounds) throw new Error('Greenhouse canvas is not laid out')
  const climateMarker = projectClimateMarker(canvasBounds)
  await page.mouse.move(climateMarker.x, climateMarker.y)
  const tooltip = page.getByTestId('greenhouse-device-tooltip')
  await expect(tooltip).toContainText('西段冠层环境模拟节点')
  await expect(tooltip).toContainText('空气温度')
  await expect(tooltip).toContainText('SHT30 + BH1750FVI')
  const tooltipBounds = await tooltip.boundingBox()
  expect(tooltipBounds).not.toBeNull()
  if (!tooltipBounds) throw new Error('Device tooltip is not laid out')
  expect(tooltipBounds.x).toBeGreaterThanOrEqual(canvasBounds.x)
  expect(tooltipBounds.y).toBeGreaterThanOrEqual(canvasBounds.y)
  expect(tooltipBounds.x + tooltipBounds.width).toBeLessThanOrEqual(canvasBounds.x + canvasBounds.width)
  expect(tooltipBounds.y + tooltipBounds.height).toBeLessThanOrEqual(canvasBounds.y + canvasBounds.height)
  await page.screenshot({ path: testInfo.outputPath('greenhouse-device-tooltip.png') })
  await page.mouse.move(canvasBounds.x + canvasBounds.width + 8, canvasBounds.y + 12)
  await expect(tooltip).toHaveCount(0)

  await page.screenshot({ path: testInfo.outputPath('greenhouse-desktop.png'), fullPage: true })
  const beforeOrbit = await page.getByTestId('greenhouse-canvas').screenshot()
  await page.mouse.move(canvasBounds.x + canvasBounds.width * 0.5, canvasBounds.y + canvasBounds.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(canvasBounds.x + canvasBounds.width * 0.63, canvasBounds.y + canvasBounds.height * 0.42, { steps: 6 })
  await page.mouse.up()
  const afterOrbit = await page.getByTestId('greenhouse-canvas').screenshot()
  expect(afterOrbit.equals(beforeOrbit)).toBe(false)
  await page.getByLabel('垄数').fill('5')
  await expect(page.getByLabel('棚内净宽（米）')).toHaveText('7.00 m')
  await expect(page.getByText('5 条栽培垄 · 双行番茄')).toBeVisible()
  await page.getByRole('button', { name: '西段冠层环境模拟节点' }).click()
  await expect(page.getByRole('heading', { name: '西段冠层环境模拟节点' })).toBeVisible()
  await page.getByLabel('X 坐标（米）').fill('15')
  await page.getByRole('button', { name: '保存布局' }).click()
  await expect(page.getByText('布局已保存到本地 Supabase')).toBeVisible()
  expect(fixture.layoutWrites).toHaveLength(1)
  expect((fixture.layoutWrites[0] as { p_layout: { geometry: { bed_count: number } } }).p_layout.geometry.bed_count).toBe(5)
  await expect(page.getByLabel('棚内净宽（米）')).toHaveText('7.00 m')
  expect(fixture.modelReads()).toBeGreaterThanOrEqual(3)
  await page.reload()
  await expect(page.getByLabel('垄数')).toHaveValue('5')
  await expect(page.getByLabel('棚内净宽（米）')).toHaveText('7.00 m')
  await expect(page.getByRole('button', { name: /西段冠层环境模拟节点/ })).toContainText('15.0m')

  await page.getByRole('button', { name: '上传并替换模拟数据' }).click()
  await expect(page.locator('.greenhouse-simulation-feedback')).toContainText('旧的模拟批次已替换')
  await page.getByLabel('模拟情境').selectOption('high_temperature')
  await page.getByRole('button', { name: '上传并替换模拟数据' }).click()
  await expect(page.locator('.greenhouse-simulation-feedback')).toContainText('旧的模拟批次已替换')
  expect(fixture.simulationWrites).toHaveLength(2)
  expect(fixture.simulatedReadings()).toHaveLength(4)
  expect(fixture.simulatedReadings().every((reading) => reading.ingest_source === 'simulated')).toBe(true)
  expect(fixture.simulatedReadings().some((reading) => reading.metric === 'air_temperature' && Number(reading.value) >= 35)).toBe(true)

  await page.goto('/ops')
  await expect(page.getByRole('heading', { name: '大棚平面图' })).toHaveCount(0)
  await expect(page.getByLabel('现场运行概况')).toBeVisible()
  for (const label of ['空气温度当前值', '空气湿度当前值', '土壤湿度当前值', '光照强度当前值']) {
    const metric = page.getByLabel(label)
    await expect(metric).toBeVisible()
    await expect(metric).toContainText('模拟数据')
    await expect(metric.locator('time')).toHaveAttribute('datetime', /.+/)
  }
  await expect(page.getByRole('row', { name: /GW-01/ })).toContainText('在线（模拟）')
  await page.reload()
  for (const label of ['空气温度当前值', '空气湿度当前值', '土壤湿度当前值', '光照强度当前值']) {
    await expect(page.getByLabel(label)).toContainText('模拟数据')
  }
  await page.getByRole('link', { name: '温室空间' }).click()
  await expect(page.getByRole('heading', { name: '番茄温室模型' })).toBeVisible()
  await expect(page.getByLabel('棚内净宽（米）')).toHaveText('7.00 m')
  await expect(page.getByRole('button', { name: /西段冠层环境模拟节点/ })).toContainText('15.0m')
  expect(fixture.mqttHealthChecks.length).toBeGreaterThan(0)
  expect(fixture.mqttHealthChecks.every((path) => path === '/api/mqtt/healthz')).toBe(true)
  expect(fixture.mqttRequests).toEqual([])

  expect(fixture.pageErrors).toEqual([])
  expect(fixture.consoleErrors).toEqual([])
  expect(fixture.externalRequests).toEqual([])
  expect(fixture.mqttRequests).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('offline and environmental alarms can be acknowledged and resolved without database writes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const fixture = await installSimulationFixture(page)
  await page.goto('/ops/greenhouse')
  await expect(page.getByRole('heading', { name: '番茄温室模型' })).toBeVisible()
  const alarmRegion = page.getByRole('region', { name: '模拟运行与告警' })
  await page.getByLabel('模拟情境').selectOption('high_temperature')
  await expect(alarmRegion.getByText('冠层温度过高')).toBeVisible()
  await alarmRegion.getByRole('button', { name: '确认告警' }).click()
  await expect(alarmRegion.getByText('已确认 · 模拟生成')).toBeVisible()
  await alarmRegion.getByRole('button', { name: '解决告警' }).click()
  await expect(alarmRegion.getByText('已解决 · 模拟生成')).toBeVisible()
  await page.getByLabel('模拟情境').selectOption('low_soil_moisture')
  await expect(page.getByRole('button', { name: /灌溉阀模拟设备/ })).toContainText('运行（模拟）')
  await page.getByLabel('模拟情境').selectOption('device_offline')
  await expect(alarmRegion.getByText(/已超过 15 分钟未模拟上报/)).toBeVisible()
  expect(fixture.layoutWrites).toHaveLength(0)
  expect(fixture.mqttRequests).toEqual([])
  expect(fixture.externalRequests).toEqual([])
  expect(fixture.pageErrors).toEqual([])
  expect(fixture.consoleErrors).toEqual([])
})

test('mobile greenhouse view switches panels without horizontal overflow', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const fixture = await installSimulationFixture(page)
  await page.goto('/ops/greenhouse')
  await expect(page.getByRole('heading', { name: '番茄温室模型' })).toBeVisible()
  await expect(page.getByTestId('greenhouse-canvas')).toBeVisible()
  await expect(page.getByLabel('棚内净宽（米）')).toHaveText('8.20 m')
  const mobilePixels = await getCanvasPixelStats(page)
  expect(mobilePixels.sampled).toBeGreaterThan(100)
  expect(mobilePixels.uniqueColors).toBeGreaterThan(8)
  await page.screenshot({ path: testInfo.outputPath('greenhouse-mobile.png') })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByTestId('greenhouse-canvas').scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('greenhouse-mobile-scene.png') })
  await page.getByRole('button', { name: '设备点位' }).click()
  await expect(page.getByRole('button', { name: /根区模拟节点/ })).toBeVisible()
  await page.getByRole('button', { name: '模拟告警' }).click()
  await expect(page.getByRole('heading', { name: '模拟告警闭环' })).toBeVisible()
  expect(fixture.mqttRequests).toEqual([])
  expect(fixture.externalRequests).toEqual([])
  expect(fixture.pageErrors).toEqual([])
  expect(fixture.consoleErrors).toEqual([])
})

test('greenhouse cross-section explains estimated zones at minimum and maximum workspace font sizes', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await installSimulationFixture(page)
  await page.goto('/ops/greenhouse')
  await expect(page.getByRole('heading', { name: '番茄温室模型' })).toBeVisible()
  await expect(page.getByRole('img', { name: /横向空间示意/ })).toBeVisible()
  await expect(page.locator('.greenhouse-cross-section-legend')).toBeVisible()

  await page.getByRole('button', { name: '外观设置' }).click()
  const fontSlider = page.getByRole('slider', { name: '工作台字号' })
  await fontSlider.focus()
  await fontSlider.press('Home')
  await expect(fontSlider).toHaveValue('12')
  await expect(page.locator('.greenhouse-cross-section-legend')).toBeVisible()
  await fontSlider.press('End')
  await expect(fontSlider).toHaveValue('18')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByRole('button', { name: '关闭外观设置' }).click()
  await page.screenshot({ path: testInfo.outputPath('greenhouse-cross-section-font-max.png'), fullPage: true })

  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await expect(page.locator('.greenhouse-cross-section-legend')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('greenhouse-cross-section-mobile-font-max.png'), fullPage: true })
})
