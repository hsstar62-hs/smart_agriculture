import { expect, test } from '@playwright/test'
import { installPublicDemoFixture } from './demo-fixture'

const greenhouseName = '运城番茄示范温室'

async function expectDashboardSections(
  page: import('@playwright/test').Page,
  mode: 'demo' | 'ops' = 'demo',
) {
  await expect(
    page.getByRole('heading', { name: mode === 'ops' ? '运维总览' : greenhouseName }),
  ).toBeVisible()
  await expect(page.getByLabel('空气温度当前值')).toBeVisible()
  await expect(page.getByRole('heading', { name: '环境趋势' })).toBeVisible()
  if (mode === 'ops') {
    await expect(page.getByLabel('总览主要信息')).toBeVisible()
    await expect(page.getByLabel('现场运行概况')).toBeVisible()
    await expect(page.getByLabel('设备台账摘要')).toBeVisible()
  }
  await expect(page.getByRole('img', { name: '空气温度趋势图' })).toBeVisible()
  const chartBounds = await page.locator('.trend-chart').boundingBox()
  expect(chartBounds?.width).toBeGreaterThan(0)
  expect(chartBounds?.height).toBeGreaterThan(0)
  await expect
    .poll(() =>
      page.locator('.trend-chart canvas').evaluateAll((canvases) =>
        canvases.reduce((count, canvas) => {
          const element = canvas as HTMLCanvasElement
          const context = element.getContext('2d')
          if (!context) return count
          const pixels = context.getImageData(0, 0, element.width, element.height).data
          for (let index = 0; index < pixels.length; index += 4) {
            if (pixels[index]! > 130 && pixels[index]! > pixels[index + 1]! * 1.3) count += 1
          }
          return count
        }, 0),
      ),
      { message: 'wait for the asynchronously loaded trend line to render' },
    )
    .toBeGreaterThan(0)
  await expect(page.getByRole('heading', { name: '设备状态' })).toBeVisible()
  await expect(page.getByText('ZigBee 边缘网关')).toBeVisible()
  await expect(
    page.getByRole('heading', { name: mode === 'ops' ? '待处理告警' : '告警记录' }),
  ).toBeVisible()
  if (mode === 'ops') {
    await expect(page.getByRole('heading', { name: '大棚平面图' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: '查看全部设备' })).toBeVisible()
  }
}

async function installAuthenticatedOpsFixture(
  page: import('@playwright/test').Page,
  options: { emptyReadings?: boolean } = {},
) {
  await page.addInitScript(
    (storageKeys) => {
      const expiresAt = Math.floor(Date.now() / 1000) + 3600
      const encode = (value: unknown) =>
        btoa(JSON.stringify(value)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
      const accessToken = [
        encode({ alg: 'HS256', typ: 'JWT' }),
        encode({
          aud: 'authenticated',
          exp: expiresAt,
          sub: '00000000-0000-4000-8000-000000000001',
        }),
        'e2e-signature',
      ].join('.')
      const session = JSON.stringify({
        access_token: accessToken,
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: expiresAt,
        refresh_token: 'e2e-refresh-token',
        user: {
          id: '00000000-0000-4000-8000-000000000001',
          aud: 'authenticated',
          role: 'authenticated',
          email: 'ops-e2e@example.test',
          app_metadata: { provider: 'email', providers: ['email'] },
          user_metadata: {},
          created_at: '2026-01-01T00:00:00.000Z',
        },
      })
      storageKeys.forEach((storageKey) => localStorage.setItem(storageKey, session))
    },
    ['sb-127-auth-token', 'sb-ebsxgelffzaykdizmnnt-auth-token'],
  )

  const greenhouseId = 'greenhouse-e2e'
  const gatewayId = 'gateway-e2e'
  const nodeId = 'node-e2e'
  const now = Date.now()
  const recordedAt = (hoursAgo: number) => new Date(now - hoursAgo * 60 * 60 * 1000).toISOString()
  const devices = [
    {
      id: gatewayId,
      greenhouse_id: greenhouseId,
      code: 'GW-01',
      name: 'ZigBee 边缘网关',
      device_type: 'gateway',
      protocol: 'ethernet',
      hardware_model: 'ZigBee/IP Gateway',
      gateway_id: null,
      status: 'online',
      status_source: 'simulated',
      signal_strength_dbm: null,
      last_seen_at: recordedAt(0.01),
      created_at: recordedAt(24),
    },
    {
      id: nodeId,
      greenhouse_id: greenhouseId,
      code: 'STM32-T01',
      name: '空气温湿度节点',
      device_type: 'sensor_node',
      protocol: 'zigbee',
      hardware_model: 'STM32 + SHT30',
      gateway_id: gatewayId,
      status: 'online',
      status_source: 'simulated',
      signal_strength_dbm: -51,
      last_seen_at: recordedAt(0.01),
      created_at: recordedAt(24),
    },
    {
      id: 'offline-node-e2e',
      greenhouse_id: greenhouseId,
      code: 'STM32-S01',
      name: '土壤湿度离线模拟节点',
      device_type: 'sensor_node',
      actuator_type: null,
      protocol: 'zigbee',
      hardware_model: 'STM32 + SEN0193',
      gateway_id: gatewayId,
      status: 'offline',
      status_source: 'simulated',
      signal_strength_dbm: -87,
      last_seen_at: recordedAt(3),
      created_at: recordedAt(24),
    },
    {
      id: 'maintenance-actuator-e2e',
      greenhouse_id: greenhouseId,
      code: 'SIM-VALVE-01',
      name: '灌溉阀维护模拟设备',
      device_type: 'actuator',
      actuator_type: 'irrigation_valve',
      protocol: 'zigbee',
      hardware_model: 'DN20 / 24V',
      gateway_id: gatewayId,
      status: 'maintenance',
      status_source: 'simulated',
      signal_strength_dbm: null,
      last_seen_at: recordedAt(0.01),
      created_at: recordedAt(24),
    },
    {
      id: 'inventory-node-e2e',
      greenhouse_id: greenhouseId,
      code: 'PLAN-NODE-01',
      name: '未接入方案节点',
      device_type: 'sensor_node',
      actuator_type: null,
      protocol: 'zigbee',
      hardware_model: '型号待采购',
      gateway_id: gatewayId,
      status: 'maintenance',
      status_source: 'inventory',
      signal_strength_dbm: null,
      last_seen_at: null,
      created_at: recordedAt(24),
    },
  ]
  const readings = [
    ['air_temperature', 24.6, '°C'],
    ['air_humidity', 67.2, '%'],
    ['soil_moisture', 42.8, '%'],
    ['light_intensity', 18200, 'lx'],
  ].flatMap(([metric, value, unit]) =>
    [6, 3, 0.5].map((hoursAgo, index) => ({
      id: `reading-${metric}-${index}`,
      device_id: nodeId,
      metric,
      value: Number(value) - index * (metric === 'light_intensity' ? 500 : 0.4),
      unit,
      recorded_at: recordedAt(hoursAgo),
      received_at: recordedAt(hoursAgo),
      quality: 'good',
      ingest_source: 'seed',
    })),
  )
  const alarms = [
    {
      id: 'alarm-e2e',
      greenhouse_id: greenhouseId,
      device_id: nodeId,
      metric: 'soil_moisture',
      severity: 'warning',
      title: '土壤湿度偏低',
      details: '土壤湿度接近设定阈值，需要关注。',
      actual_value: 34.2,
      threshold_value: 35,
      status: 'open',
      opened_at: recordedAt(1),
      acknowledged_at: null,
      acknowledged_by: null,
      resolved_at: null,
      created_at: recordedAt(1),
    },
    {
      id: 'alarm-info-e2e',
      greenhouse_id: greenhouseId,
      device_id: nodeId,
      metric: 'air_humidity',
      severity: 'info',
      title: '棚内湿度提示',
      details: '棚内湿度进入提醒范围。',
      actual_value: 72,
      threshold_value: 70,
      status: 'open',
      opened_at: recordedAt(2),
      acknowledged_at: null,
      acknowledged_by: null,
      resolved_at: null,
      created_at: recordedAt(2),
    },
    {
      id: 'alarm-critical-e2e',
      greenhouse_id: greenhouseId,
      device_id: nodeId,
      metric: 'air_temperature',
      severity: 'critical',
      title: '棚内高温严重告警',
      details: '棚内温度超过严重告警阈值。',
      actual_value: 39,
      threshold_value: 35,
      status: 'acknowledged',
      opened_at: recordedAt(3),
      acknowledged_at: recordedAt(2.5),
      acknowledged_by: '运维值守员',
      resolved_at: null,
      created_at: recordedAt(3),
    },
  ]

  await page.route('**/rest/v1/**', async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'GET,POST,OPTIONS',
          'access-control-allow-headers': '*',
        },
      })
      return
    }

    const url = new URL(request.url())
    if (url.pathname.endsWith('/rpc/ops_job') || url.pathname.endsWith('/rpc/ops_drill_feed')) {
      const answer = url.pathname.endsWith('/ops_job') ? 'admin' : []
      return route.fulfill({status:200,json:answer,headers:{'access-control-allow-origin':'*'}})
    }
    if (url.pathname.endsWith('/rpc/current_user_is_operator')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: 'true',
      })
      return
    }
    if (url.pathname.endsWith('/rpc/current_user_is_operator_admin')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: 'false',
      })
      return
    }
    const table = url.pathname.split('/').at(-1)
    const greenhouse = {
      id: 'greenhouse-e2e',
      code: 'YC-TOMATO-01',
      name: greenhouseName,
      province: '山西省',
      city: '运城市',
      crop: '番茄',
      area_m2: 1200,
      responsible_person: '郝帅',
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
      created_at: '2026-01-01T00:00:00.000Z',
      is_demo: false,
    }
    const body =
      table === 'greenhouses'
        ? request.headers().accept?.includes('application/vnd.pgrst.object+json')
          ? greenhouse
          : [greenhouse]
        : table === 'devices'
          ? devices
          : table === 'sensor_readings'
            ? options.emptyReadings
              ? []
              : readings
            : table === 'alarms'
              ? alarms
              : []

    await route.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(body),
    })
  })

  await page.route('**/api/mqtt/healthz', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'bridge unavailable' }),
    }),
  )
}

async function expectMobileSidebarClosed(page: import('@playwright/test').Page) {
  await page.waitForFunction(() => {
    const sidebar = document.querySelector('.ops-sidebar')
    return !sidebar || sidebar.getBoundingClientRect().right <= 0
  })
}

test('demo dashboard renders at desktop size', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installPublicDemoFixture(page)
  await page.goto('/demo')
  await expectDashboardSections(page)

  await page.screenshot({
    path: testInfo.outputPath('dashboard-desktop.png'),
    fullPage: true,
  })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
})

test('demo dashboard remains readable at mobile size', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await installPublicDemoFixture(page)
  await page.goto('/demo')
  await expectDashboardSections(page)

  await page.screenshot({
    path: testInfo.outputPath('dashboard-mobile.png'),
    fullPage: true,
  })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
})

test('anonymous visits to ops are redirected to login', async ({ page }) => {
  await page.goto('/ops')

  await expect(page).toHaveURL(/\/ops\/login$/)
  await expect(page.getByRole('heading', { name: '运维登录' })).toBeVisible()
})

test('ops page changes use a brief gradient cue and respect reduced motion', async ({ page }) => {
  const routeAnimations: string[] = []
  await page.exposeFunction('recordOpsRouteAnimation', (name: string, pseudoElement: string) => {
    routeAnimations.push(`${name}:${pseudoElement}`)
  })
  await page.addInitScript(() => {
    document.addEventListener('animationstart', (event) => {
      const animation = event as AnimationEvent & { pseudoElement?: string }
      if (animation.animationName === 'ops-route-gradient') {
        const record = (window as Window & {
          recordOpsRouteAnimation?: (name: string, pseudoElement: string) => void
        }).recordOpsRouteAnimation
        record?.(animation.animationName, animation.pseudoElement ?? '')
      }
    })
  })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await installAuthenticatedOpsFixture(page)
  await page.goto('/ops')
  await expect(page.getByRole('heading', { name: '运维总览' })).toBeVisible()
  await page.getByRole('link', { name: '设备管理', exact: true }).click()
  await expect(page.getByRole('heading', { name: '设备台账' })).toBeVisible()
  await expect.poll(() => routeAnimations.length).toBeGreaterThan(0)
  expect(routeAnimations.some((animation) => animation === 'ops-route-gradient:::before')).toBe(true)
  await expect(page.locator('.ops-route-enter-active')).toHaveCount(0)

  const normalMotionCount = routeAnimations.length
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('link', { name: '告警', exact: true }).click()
  await expect(page.getByRole('heading', { name: '告警处置' })).toBeVisible()
  expect(routeAnimations).toHaveLength(normalMotionCount)
})

test('theme switch plays a brief pixel-and-rim transition and respects reduced motion', async ({
  page,
}) => {
  const themeAnimations: string[] = []
  await page.exposeFunction('recordOpsThemeAnimation', (name: string) => {
    themeAnimations.push(name)
  })
  await page.addInitScript(() => {
    document.addEventListener('animationstart', (event) => {
      const name = (event as AnimationEvent).animationName
      if (name.startsWith('ops-theme-')) {
        const record = (window as Window & {
          recordOpsThemeAnimation?: (animationName: string) => void
        }).recordOpsThemeAnimation
        record?.(name)
      }
    })
  })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await installAuthenticatedOpsFixture(page)
  await page.goto('/ops')
  await page.getByRole('button', { name: '外观设置' }).click()
  await page.getByRole('button', { name: '选择主题配色 日光暖白' }).click()
  await expect.poll(() => themeAnimations.length).toBeGreaterThan(0)
  expect(themeAnimations).toContain('ops-theme-rim-sweep')
  expect(themeAnimations).toContain('ops-theme-pixel-form')
  await expect(page.locator('.ops-theme-switch-track')).not.toHaveClass(/is-animating/)

  const normalMotionCount = themeAnimations.length
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('button', { name: '选择主题配色 夜间墨绿' }).click()
  await expect(page.locator('.ops-shell')).toHaveAttribute('data-ops-theme', 'night-shift')
  await page.waitForTimeout(80)
  expect(themeAnimations).toHaveLength(normalMotionCount)
})

test('authenticated ops navigation reports MQTT unavailable without overflow', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installAuthenticatedOpsFixture(page)
  await page.goto('/ops')

  await expect(page.locator('.ops-current-title')).toHaveText('总览')
  await expect(page.locator('.ops-page-title')).toHaveCount(0)
  await expectDashboardSections(page, 'ops')
  const pumpLinkage = page.locator('[aria-label="土壤水分与水泵联动"]')
  await expect(pumpLinkage).toContainText('自动灌溉模拟')
  await expect(pumpLinkage).toContainText('土壤水分 42%')
  await expect(pumpLinkage.locator('.ops-pump-state')).toHaveClass(/is-unknown/)
  await expect(pumpLinkage.locator('.ops-pump-state')).toContainText('水泵状态未知')
  await expect(page.locator('.ops-shell-overview')).toHaveCount(1)
  await expect(page.getByRole('navigation', { name: '运维导航' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: '温室' })).toHaveCount(1)
  await expect(page.getByLabel('场站信息')).toHaveCount(0)
  const metricsBounds = await page.locator('.ops-overview-metrics-card').boundingBox()
  const trendDesktopBounds = await page.locator('.trend-panel').boundingBox()
  expect(metricsBounds).not.toBeNull()
  expect(trendDesktopBounds).not.toBeNull()
  if (!metricsBounds || !trendDesktopBounds) throw new Error('Overview cards are not laid out')
  expect(Math.abs(metricsBounds.y - trendDesktopBounds.y)).toBeLessThanOrEqual(1)
  await expect(page.locator('.ops-alert-card')).toBeVisible()
  await expect(page.locator('.ops-alert-card')).toHaveClass(/ops-alert-card-emphasis/)
  await expect(page.getByRole('progressbar', { name: '已接入设备在线率' })).toBeVisible()
  await expect(page.getByRole('button', { name: '24 小时' })).toHaveCSS('white-space', 'nowrap')
  for (const width of [1920, 1600, 1366, 1024, 900, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), {
        message: `no horizontal overflow at ${width}px`,
      })
      .toBe(true)
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: '折叠导航栏' }).click()
  await expect(page.locator('.ops-shell')).toHaveClass(/is-sidebar-collapsed/)
  await expect(page.getByRole('link', { name: '温室空间' })).toBeVisible()
  await page.getByRole('button', { name: '展开导航栏' }).click()
  await expect(page.locator('.ops-shell')).not.toHaveClass(/is-sidebar-collapsed/)
  await page.setViewportSize({ width: 900, height: 900 })
  const trendBounds = await page.locator('.trend-panel').boundingBox()
  const alarmBounds = await page.locator('.alarm-panel').boundingBox()
  expect(trendBounds).not.toBeNull()
  expect(alarmBounds).not.toBeNull()
  if (!trendBounds || !alarmBounds) throw new Error('Operations overview panels are not laid out')
  expect(alarmBounds.y).toBeGreaterThanOrEqual(trendBounds.y + trendBounds.height - 1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.screenshot({ path: testInfo.outputPath('ops-overview-desktop.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )

  await page.getByRole('link', { name: '设备管理', exact: true }).click()
  await expect(page.getByRole('heading', { name: '设备台账' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: '温室' })).toHaveCount(1)
  await expect(page.getByLabel('场站信息')).toBeVisible()
  await expect(page.getByRole('table').getByText('告警', { exact: true })).toBeVisible()
  await expect(page.getByRole('table').getByText('离线', { exact: true })).toBeVisible()
  await expect(page.getByRole('table').getByText('维护中', { exact: true })).toBeVisible()
  await expect(page.locator('.device-source-badge').filter({ hasText: '模拟' })).toHaveCount(4)
  await expect(page.getByRole('table').getByText('未接入', { exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('ops-devices-desktop.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )

  await page.getByRole('link', { name: '告警', exact: true }).click()
  await expect(page.getByRole('heading', { name: '告警处置' })).toBeVisible()
  await expect(page.locator('.severity-mark.severity-info')).toContainText('提示')
  await expect(page.locator('.severity-mark.severity-warning')).toContainText('预警')
  await expect(page.locator('.severity-mark.severity-critical')).toContainText('严重')
  await page.waitForTimeout(220)
  await page.screenshot({ path: testInfo.outputPath('ops-alarms-desktop.png'), fullPage: true })
  await page.getByRole('button', { name: '外观设置' }).click()
  for (const themeName of ['田野青绿', '日光暖白', '夜间墨绿']) {
    await page.getByRole('button', { name: `选择主题配色 ${themeName}` }).click()
    const expectedTheme = {
      田野青绿: {
        id: 'field',
        text: 'rgb(37, 49, 59)',
        muted: 'rgb(93, 109, 120)',
      },
      日光暖白: {
        id: 'daylight',
        text: 'rgb(51, 52, 58)',
        muted: 'rgb(104, 101, 93)',
      },
      夜间墨绿: {
        id: 'night-shift',
        text: 'rgb(229, 240, 230)',
        muted: 'rgb(146, 166, 153)',
      },
    }[themeName]
    await expect(page.locator('.ops-shell')).toHaveAttribute('data-ops-theme', expectedTheme.id)
    const severityContrasts = await page.locator('.severity-mark').evaluateAll((elements) => {
      const luminance = (color: string) => {
        const values = color.match(/[\d.]+/g)?.slice(0, 3).map(Number)
        if (!values || values.length < 3) return 0
        const channels = values.map((value) => {
          const normalized = value / 255
          return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
      }
      return elements.map((element) => {
        const style = getComputedStyle(element)
        const [light, dark] = [luminance(style.color), luminance(style.backgroundColor)].sort(
          (a, b) => b - a,
        )
        return (light + 0.05) / (dark + 0.05)
      })
    })
    expect(Math.min(...severityContrasts)).toBeGreaterThanOrEqual(4.5)

    await page.getByRole('link', { name: '设备管理', exact: true }).click()
    await expect(page.getByRole('heading', { name: '设备台账' })).toBeVisible()
    await expect
      .poll(() =>
        page
          .locator('.ops-device-type-card')
          .first()
          .evaluate((element) => getComputedStyle(element).color),
      )
      .toBe(expectedTheme.text)
    await expect
      .poll(() =>
        page
          .locator('.device-table th')
          .first()
          .evaluate((element) => getComputedStyle(element).color),
      )
      .toBe(expectedTheme.muted)
    const tableHeaderContrast = await page.locator('.device-table th').first().evaluate((element) => {
      const luminance = (color: string) => {
        const values = color.match(/[\d.]+/g)?.slice(0, 3).map(Number)
        if (!values || values.length < 3) return 0
        const channels = values.map((value) => {
          const normalized = value / 255
          return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
      }
      const style = getComputedStyle(element)
      const [light, dark] = [luminance(style.color), luminance(style.backgroundColor)].sort(
        (a, b) => b - a,
      )
      return (light + 0.05) / (dark + 0.05)
    })
    expect(tableHeaderContrast).toBeGreaterThanOrEqual(4.5)
    const deviceTypeContrasts = await page
      .locator('.ops-device-type-card')
      .evaluateAll((elements) => {
        const luminance = (color: string) => {
          const values = color.match(/[\d.]+/g)?.slice(0, 3).map(Number)
          if (!values || values.length < 3) return 0
          const channels = values.map((value) => {
            const normalized = value / 255
            return normalized <= 0.04045
              ? normalized / 12.92
              : ((normalized + 0.055) / 1.055) ** 2.4
          })
          return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
        }
        return elements.map((element) => {
          const style = getComputedStyle(element)
          const [light, dark] = [luminance(style.color), luminance(style.backgroundColor)].sort(
            (a, b) => b - a,
          )
          return (light + 0.05) / (dark + 0.05)
        })
      })
    expect(deviceTypeContrasts).toHaveLength(5)
    expect(Math.min(...deviceTypeContrasts)).toBeGreaterThanOrEqual(4.5)
    await page.getByRole('button', { name: '查看设备详情：空气温湿度节点' }).click()
    const drawerContrast = await page.locator('.device-drawer').evaluate((element) => {
      const luminance = (color: string) => {
        const values = color.match(/[\d.]+/g)?.slice(0, 3).map(Number)
        if (!values || values.length < 3) return 0
        const channels = values.map((value) => {
          const normalized = value / 255
          return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
      }
      const style = getComputedStyle(element)
      const [light, dark] = [luminance(style.color), luminance(style.backgroundColor)].sort(
        (a, b) => b - a,
      )
      return {
        background: style.backgroundColor,
        contrast: (light + 0.05) / (dark + 0.05),
      }
    })
    expect(drawerContrast.background).not.toBe('rgba(0, 0, 0, 0)')
    expect(drawerContrast.contrast).toBeGreaterThanOrEqual(4.5)
    if (themeName === '田野青绿') {
      await expect(page.locator('.device-drawer')).toHaveCSS('transform', 'none')
      await page.screenshot({ path: testInfo.outputPath('device-details-field-theme.png') })
    }
    await page.getByRole('button', { name: '关闭设备详情' }).click()
    if (themeName === '夜间墨绿') {
      await page.screenshot({
        path: testInfo.outputPath('ops-devices-night-desktop.png'),
        fullPage: true,
      })
    }
    await page.getByRole('link', { name: '告警', exact: true }).click()
  }
  const maximumFontSlider = page.getByRole('slider', { name: '工作台字号' })
  await maximumFontSlider.focus()
  await maximumFontSlider.press('End')
  await expect(maximumFontSlider).toHaveValue('18')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  await page.getByRole('button', { name: '关闭外观设置' }).click()

  await page.getByRole('link', { name: 'MQTT 接入', exact: true }).click()
  await expect(page.locator('.mqtt-status-copy strong')).toHaveText('未知/未连接')
  await expect(page.getByRole('alert')).toContainText('HTTP 503')
  await expect(page.getByText('Broker在线', { exact: true })).toHaveCount(0)
  await page.waitForTimeout(220)
  await page.screenshot({ path: testInfo.outputPath('mqtt-desktop.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.ops-page-title')).toHaveText('MQTT 接入')
  await expectMobileSidebarClosed(page)
  expect(
    await page.locator('.mqtt-example-block pre').evaluateAll((elements) =>
      elements.every((element) => element.scrollWidth <= element.clientWidth),
    ),
  ).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('mqtt-mobile.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )

  await page.getByRole('button', { name: '打开导航' }).click()
  await expect(page.getByRole('navigation', { name: '运维导航' })).toBeVisible()
  await page.getByRole('link', { name: '设备管理', exact: true }).click()
  await expect(page.getByRole('heading', { name: '设备台账' })).toBeVisible()
  await expectMobileSidebarClosed(page)
  await page.screenshot({ path: testInfo.outputPath('ops-devices-mobile.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )

  await page.getByRole('button', { name: '打开导航' }).click()
  await page.getByRole('link', { name: '总览', exact: true }).click()
  await expect(page.locator('.ops-current-title')).toHaveText('总览')
  await expect(page.getByRole('heading', { name: '运维总览' })).toBeVisible()
  await expectMobileSidebarClosed(page)
  await page.screenshot({
    path: testInfo.outputPath('ops-overview-mobile.png'),
    fullPage: true,
    animations: 'disabled',
  })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )

  await page.route('**/auth/v1/logout', (route) => route.fulfill({ status: 204 }))
  await page.getByRole('button', { name: '退出登录' }).click()
  await expect(page).toHaveURL(/\/ops\/login$/)
  await expect(page.getByRole('heading', { name: '运维登录' })).toBeVisible()
})

test('mobile device inventory exposes the horizontally scrollable table to touch and keyboard users', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await installAuthenticatedOpsFixture(page)
  await page.goto('/ops/devices')
  await expect(page.getByRole('heading', { name: '设备台账' })).toBeVisible()

  const tableScroll = page.locator('.device-table-scroll')
  await expect(tableScroll).toHaveAttribute('tabindex', '0')
  await expect(tableScroll).toHaveAttribute('aria-label', /横向滚动/)
  await expect(page.locator('.device-table-scroll-hint')).toBeVisible()
  expect(
    await tableScroll.evaluate((element) => element.scrollWidth > element.clientWidth),
  ).toBe(true)

  await page.getByRole('button', { name: '外观设置' }).click()
  const fontSlider = page.getByRole('slider', { name: '工作台字号' })
  await fontSlider.focus()
  await fontSlider.press('End')
  await expect(fontSlider).toHaveValue('18')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )

  await page.setViewportSize({ width: 320, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  const filterBounds = await page.locator('.device-filter-toolbar > *').evaluateAll((elements) =>
    elements.map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return { x, y, right: x + width, bottom: y + height }
    }),
  )
  expect(filterBounds[0].bottom).toBeLessThanOrEqual(filterBounds[1].y + 1)
  expect(filterBounds[1].right).toBeLessThanOrEqual(filterBounds[2].x + 1)
  const filterLabelHeights = await page.locator('.device-filter-field > span').evaluateAll((elements) =>
    elements.map((element) => ({
      height: element.getBoundingClientRect().height,
      fontSize: Number.parseFloat(getComputedStyle(element).fontSize),
    })),
  )
  expect(filterLabelHeights.every(({ height, fontSize }) => height <= fontSize * 1.5)).toBe(true)
  await page.getByRole('button', { name: '关闭外观设置' }).click()
  await page.screenshot({ path: testInfo.outputPath('ops-devices-mobile-font-max.png'), fullPage: true })

  await page.getByRole('combobox', { name: '设备状态' }).focus()
  await page.keyboard.press('Tab')
  await expect(tableScroll).toBeFocused()
  expect(await tableScroll.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe(
    'solid',
  )
})

test('device management filters live inventory and opens type-specific, keyboard-accessible details', async ({
  page,
}, testInfo) => {
  const consoleErrors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => consoleErrors.push(error.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  await installAuthenticatedOpsFixture(page)
  await page.route('**/api/mqtt/healthz', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'degraded',
        brokerConnected: false,
        ingestDegraded: false,
        startedAt: new Date().toISOString(),
        lastMessageAt: null,
        lastMessageDeviceCode: null,
        acceptedCount: 0,
        rejectedCount: 0,
      }),
    }),
  )
  await page.goto('/ops/devices')

  await expect(page.getByRole('heading', { name: '设备管理' })).toBeVisible()
  await expect(page.getByLabel('设备总数')).toContainText('5')
  await expect(page.getByLabel('在线设备')).toContainText('2')
  await expect(page.getByLabel('离线设备')).toContainText('1')
  await expect(page.getByLabel('告警设备')).toContainText('1')
  await expect(page.locator('.device-table tbody tr')).toHaveCount(5)
  await expect(page.locator('.device-signal[aria-label="无信号数据"]').first()).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('devices-desktop.png'), fullPage: true })

  const sensorName = page.getByRole('button', { name: '查看设备详情：空气温湿度节点' })
  await sensorName.click()
  const sensorDrawer = page.getByRole('dialog', { name: '空气温湿度节点设备详情' })
  await expect(sensorDrawer).toBeVisible()
  await expect(sensorDrawer).toContainText('23.8 °C')
  await expect(sensorDrawer).toContainText('空气湿度')
  await expect(sensorDrawer).toContainText('近期上报记录')
  await expect(page.getByRole('button', { name: '关闭设备详情' })).toBeFocused()
  await expect(page.locator('.device-drawer')).toHaveCSS('transform', 'none')
  await page.screenshot({ path: testInfo.outputPath('device-details-desktop.png') })
  await page.keyboard.press('Escape')
  await expect(sensorDrawer).toHaveCount(0)
  await expect(sensorName).toBeFocused()

  await page.getByRole('button', { name: '查看详情：灌溉阀维护模拟设备' }).click()
  const actuatorDrawer = page.getByRole('dialog', { name: '灌溉阀维护模拟设备设备详情' })
  await expect(actuatorDrawer).toContainText('执行器运行状态')
  await expect(actuatorDrawer).toContainText('维护中')
  await expect(actuatorDrawer).toContainText('执行器不提供传感器读数')
  await expect(actuatorDrawer).not.toContainText('空气温度')
  await page.getByRole('button', { name: '关闭设备详情' }).click()

  await page.getByRole('combobox', { name: '通信协议' }).selectOption('zigbee')
  await page.getByRole('combobox', { name: '设备类型' }).selectOption('actuator')
  await page.getByRole('combobox', { name: '设备状态' }).selectOption('maintenance')
  await expect(page.locator('.device-table tbody tr')).toHaveCount(1)
  await expect(page.locator('.device-table tbody')).toContainText('灌溉阀维护模拟设备')

  await page.getByRole('button', { name: '添加设备' }).click()
  await expect(page.getByLabel('设备录入说明')).toContainText('暂不支持在网页端录入设备')
  await expect(page.locator('.device-table tbody tr')).toHaveCount(1)
  await page.getByRole('button', { name: '关闭录入说明' }).click()
  await page.getByRole('button', { name: '刷新设备数据' }).click()
  await expect(page.locator('.device-table tbody tr')).toHaveCount(1)

  await page.getByRole('combobox', { name: '通信协议' }).selectOption('all')
  await page.getByRole('combobox', { name: '设备类型' }).selectOption('all')
  await page.getByRole('combobox', { name: '设备状态' }).selectOption('all')
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      .toBe(true)
  }

  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: testInfo.outputPath('devices-mobile.png'), fullPage: true })
  await page.getByRole('button', { name: '查看详情：灌溉阀维护模拟设备' }).click()
  await expect(page.getByRole('dialog', { name: '灌溉阀维护模拟设备设备详情' })).toBeVisible()
  const drawerBounds = await page.locator('.device-drawer').boundingBox()
  expect(drawerBounds?.width).toBeLessThanOrEqual(390.1)
  await expect(page.locator('.device-drawer')).toHaveCSS('transform', 'none')
  await page.screenshot({ path: testInfo.outputPath('device-details-mobile.png') })
  await page.getByRole('button', { name: '关闭设备详情' }).click()
  expect(consoleErrors).toEqual([])
})

test('ops appearance is readable, labels simulated operations, and stays scoped to ops', async ({
  page,
}, testInfo) => {
  const consoleErrors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => consoleErrors.push(error.message))

  await page.setViewportSize({ width: 1280, height: 900 })
  await installAuthenticatedOpsFixture(page)
  await page.route('**/api/mqtt/healthz', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'ok',
        brokerConnected: true,
        ingestDegraded: false,
        startedAt: new Date().toISOString(),
        lastMessageAt: null,
        lastMessageDeviceCode: null,
        acceptedCount: 0,
        rejectedCount: 0,
      }),
    }),
  )
  await page.goto('/demo')
  await expect(page.locator('.dashboard-page')).toBeVisible()
  const demoCanvasBefore = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)

  await page.goto('/ops')
  await expect(page.locator('.ops-current-title')).toHaveText('总览')
  await page.keyboard.press('Tab')
  const skipLink = page.getByRole('link', { name: '跳到主内容' })
  await expect(skipLink).toBeFocused()
  expect(await skipLink.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe('solid')

  const metricsTop = await page.locator('.metrics-section-ops').evaluate((element) =>
    element.getBoundingClientRect().top,
  )
  const operationsSummaryTop = await page.locator('.ops-dashboard-summary').evaluate((element) =>
    element.getBoundingClientRect().top,
  )
  expect(metricsTop).toBeLessThan(operationsSummaryTop)
  expect(
    await page.locator('.dashboard-content-ops .device-name').first().evaluate((element) =>
      getComputedStyle(element).color,
    ),
  ).toBe('rgb(37, 49, 59)')
  await expect(page.locator('.ops-overview-metrics-card')).toHaveCSS('padding', '0px')

  await expect(page.locator('.ops-simulation-notice')).toContainText(
    '设备状态、遥测与告警均为模拟数据',
  )

  const fieldBackground = await page.locator('.ops-shell').evaluate((element) =>
    getComputedStyle(element).backgroundColor,
  )
  expect(fieldBackground).toBe('rgb(238, 243, 246)')

  await page.getByRole('button', { name: '外观设置' }).click()
  const themeTrack = page.locator('.ops-theme-switch-track')
  await expect(themeTrack).toHaveAttribute('data-selected-theme', 'field')
  const themeTrackBounds = await themeTrack.boundingBox()
  if (!themeTrackBounds) throw new Error('Theme switch track is not laid out')
  await page.mouse.move(themeTrackBounds.x + 8, themeTrackBounds.y + themeTrackBounds.height / 2)
  await page.mouse.down()
  await page.mouse.move(
    themeTrackBounds.x + themeTrackBounds.width - 8,
    themeTrackBounds.y + themeTrackBounds.height / 2,
    { steps: 8 },
  )
  await page.mouse.up()
  await expect(themeTrack).toHaveAttribute('data-selected-theme', 'night-shift')
  await expect(page.locator('.ops-shell')).toHaveAttribute('data-ops-theme', 'night-shift')

  await page.getByRole('button', { name: '选择主题配色 日光暖白' }).click()
  await expect
    .poll(() =>
      page.locator('.ops-shell').evaluate((element) => getComputedStyle(element).backgroundColor),
    )
    .toBe('rgb(248, 247, 242)')
  await page.getByRole('button', { name: '关闭外观设置' }).click()
  await page.screenshot({ path: testInfo.outputPath('ops-daylight-desktop.png'), fullPage: true })

  await page.getByRole('button', { name: '外观设置' }).click()
  await page.getByRole('button', { name: '选择主题配色 夜间墨绿' }).click()
  await expect
    .poll(() =>
      page.locator('.ops-shell').evaluate((element) => getComputedStyle(element).backgroundColor),
    )
    .toBe('rgb(12, 23, 18)')
  await page.getByRole('button', { name: '关闭外观设置' }).click()
  await page.screenshot({ path: testInfo.outputPath('ops-night-desktop.png'), fullPage: true })
  await page.getByRole('button', { name: '外观设置' }).click()
  await page.getByRole('button', { name: '选择主题配色 日光暖白' }).click()

  const fontSlider = page.getByRole('slider', { name: '工作台字号' })
  await fontSlider.focus()
  await fontSlider.press('Home')
  await expect(fontSlider).toHaveValue('12')
  const metricSourceFontSize = await page.locator('.metric-source').first().evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).fontSize),
  )
  expect(metricSourceFontSize).toBeGreaterThanOrEqual(12)
  const tableHeaderFontSize = await page.locator('.device-table-wrap th').first().evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).fontSize),
  )
  expect(tableHeaderFontSize).toBeGreaterThanOrEqual(12)
  await fontSlider.press('Escape')
  await expect(page.getByRole('dialog', { name: '外观与可读性' })).toHaveCount(0)

  await page.setViewportSize({ width: 320, height: 740 })
  await expectMobileSidebarClosed(page)
  await page.getByRole('button', { name: '外观设置' }).click()
  await expect(page.locator('.ops-shell')).toBeVisible()
  await expect(page.locator('.ops-appearance-popover')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('ops-appearance-mobile.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )

  await page.goto('/demo')
  await expect(page.locator('.dashboard-page')).toBeVisible()
  await expect(page.locator('.ops-shell')).toHaveCount(0)
  const demoCanvasAfter = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(demoCanvasAfter).toBe(demoCanvasBefore)
  expect(consoleErrors).toEqual([])
})

test('overview visual treatment keeps glass cards readable across themes and chart controls usable', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await installAuthenticatedOpsFixture(page)
  await page.goto('/ops')

  const metricCard = page.locator('.metrics-grid-ops .metric-card').first()
  const treatment = async () =>
    metricCard.evaluate((element) => {
      const style = getComputedStyle(element)
      return {
        backdropFilter: style.backdropFilter,
        backgroundColor: style.backgroundColor,
        borderRadius: Number.parseFloat(style.borderRadius),
        boxShadow: style.boxShadow,
      }
    })
  const alphaOf = (color: string) => {
    const slashAlpha = color.match(/\/\s*([\d.]+)\s*\)$/)
    if (slashAlpha) return Number(slashAlpha[1])
    const commaAlpha = color.match(/,\s*([\d.]+)\s*\)$/)
    return commaAlpha ? Number(commaAlpha[1]) : 1
  }

  await expect(metricCard).toBeVisible()
  await page.getByRole('button', { name: '外观设置', exact: true }).click()
  for (const theme of [
    ['田野青绿', 'field'],
    ['日光暖白', 'daylight'],
    ['夜间墨绿', 'night-shift'],
  ] as const) {
    await page.getByRole('button', { name: `选择主题配色 ${theme[0]}` }).click()
    await expect(page.locator('.ops-shell')).toHaveAttribute('data-ops-theme', theme[1])

    const styles = await treatment()
    expect(styles.backdropFilter).toContain('blur')
    expect(styles.borderRadius).toBeGreaterThanOrEqual(12)
    expect(styles.boxShadow).not.toBe('none')
    expect(alphaOf(styles.backgroundColor)).toBeGreaterThan(0.82)
    expect(alphaOf(styles.backgroundColor)).toBeLessThan(1)
  }

  await page.getByRole('button', { name: '关闭外观设置' }).click()
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.screenshot({ path: testInfo.outputPath('ops-overview-visual-desktop.png'), fullPage: true })
  await page.getByLabel('趋势指标').selectOption('air_humidity')
  await expect(page.getByRole('img', { name: '空气湿度趋势图' })).toBeVisible()
  await page.getByRole('button', { name: '6 小时' }).click()
  await expect(page.getByRole('button', { name: '6 小时' })).toHaveAttribute('aria-pressed', 'true')
  const chartBounds = await page.locator('.trend-chart').boundingBox()
  if (!chartBounds) throw new Error('Overview trend chart is not laid out')
  await page.mouse.move(
    chartBounds.x + chartBounds.width * 0.72,
    chartBounds.y + chartBounds.height * 0.42,
  )
  const tooltip = page.locator('.ops-overview-chart-tooltip')
  await expect(tooltip).toBeVisible()
  await expect(tooltip).toContainText('%')
  await expect(tooltip).toHaveCSS('border-radius', '10px')
  await expect(tooltip).toHaveCSS('backdrop-filter', 'blur(10px)')
  const [tooltipBackground, configuredTooltipBackground] = await Promise.all([
    tooltip.evaluate((element) => getComputedStyle(element).backgroundColor),
    page.locator('.trend-chart').evaluate((element) => {
      const probe = document.createElement('span')
      probe.style.backgroundColor = getComputedStyle(element)
        .getPropertyValue('--ops-chart-tooltip-bg')
        .trim()
      document.body.append(probe)
      const color = getComputedStyle(probe).backgroundColor
      probe.remove()
      return color
    }),
  ])
  expect(tooltipBackground).toBe(configuredTooltipBackground)
  await page.screenshot({ path: testInfo.outputPath('ops-overview-chart-tooltip.png') })
  await page.mouse.move(10, 10)

  await page.setViewportSize({ width: 390, height: 844 })
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true)
  await page.screenshot({ path: testInfo.outputPath('ops-overview-visual-mobile.png'), fullPage: true })
})

test('overview trend chart follows theme changes after readings arrive from an empty state', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  await installAuthenticatedOpsFixture(page, { emptyReadings: true })
  await page.goto('/ops')
  await expect(page.locator('.chart-empty')).toHaveText('暂无实际趋势读数')

  await page.getByRole('button', { name: '外观设置', exact: true }).click()
  await page.getByRole('button', { name: '选择主题配色 夜间墨绿' }).click()
  await expect(page.locator('.ops-shell')).toHaveAttribute('data-ops-theme', 'night-shift')
  await page.getByRole('button', { name: '关闭外观设置' }).click()

  await page.route('**/rest/v1/sensor_readings**', (route) => {
    const recordedAt = new Date().toISOString()
    return route.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify([
        {
          id: 'late-reading-1',
          device_id: 'node-e2e',
          metric: 'air_temperature',
          value: 23.1,
          unit: '°C',
          recorded_at: new Date(Date.now() - 60_000).toISOString(),
          received_at: recordedAt,
          quality: 'good',
          ingest_source: 'seed',
        },
        {
          id: 'late-reading-2',
          device_id: 'node-e2e',
          metric: 'air_temperature',
          value: 23.4,
          unit: '°C',
          recorded_at: new Date(Date.now() - 30_000).toISOString(),
          received_at: recordedAt,
          quality: 'good',
          ingest_source: 'seed',
        },
      ]),
    })
  })
  await page.getByRole('button', { name: '刷新数据' }).click()
  await expect(page.getByRole('img', { name: '空气温度趋势图' })).toBeVisible()

  const chartBounds = await page.locator('.trend-chart').boundingBox()
  if (!chartBounds) throw new Error('Overview trend chart is not laid out')
  await page.mouse.move(
    chartBounds.x + chartBounds.width * 0.72,
    chartBounds.y + chartBounds.height * 0.42,
  )
  const tooltip = page.locator('.ops-overview-chart-tooltip')
  await expect(tooltip).toBeVisible()

  await page.getByRole('button', { name: '外观设置', exact: true }).click()
  await page.getByRole('button', { name: '选择主题配色 日光暖白' }).click()
  await expect(page.locator('.ops-shell')).toHaveAttribute('data-ops-theme', 'daylight')
  await page.getByRole('button', { name: '关闭外观设置' }).click()
  await page.mouse.move(
    chartBounds.x + chartBounds.width * 0.72,
    chartBounds.y + chartBounds.height * 0.42,
  )

  const [tooltipBackground, configuredTooltipBackground] = await Promise.all([
    tooltip.evaluate((element) => getComputedStyle(element).backgroundColor),
    page.locator('.trend-chart').evaluate((element) => {
      const probe = document.createElement('span')
      probe.style.backgroundColor = getComputedStyle(element)
        .getPropertyValue('--ops-chart-tooltip-bg')
        .trim()
      document.body.append(probe)
      const color = getComputedStyle(probe).backgroundColor
      probe.remove()
      return color
    }),
  ])
  expect(tooltipBackground).toBe(configuredTooltipBackground)
})

test('ops unified visual system exposes shared palette tokens across routes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installAuthenticatedOpsFixture(page)
  await page.goto('/ops')

  const shell = page.locator('.ops-shell')
  const fieldTokens = await shell.evaluate((element) => {
    const styles = getComputedStyle(element)
    return {
      page: styles.getPropertyValue('--ops-page').trim().toLowerCase(),
      blue: styles.getPropertyValue('--ops-blue').trim().toLowerCase(),
      green: styles.getPropertyValue('--ops-green').trim().toLowerCase(),
      amber: styles.getPropertyValue('--ops-amber-accent').trim().toLowerCase(),
      glass: styles.getPropertyValue('--ops-surface-glass').trim(),
      backgroundImage: styles.backgroundImage,
    }
  })

  expect(fieldTokens.page).toBe('#eef3f6')
  expect(fieldTokens.blue).toBe('#347d9f')
  expect(fieldTokens.green).toBe('#2f7958')
  expect(fieldTokens.amber).toBe('#d99536')
  expect(fieldTokens.glass).toContain('88%')
  expect(fieldTokens.backgroundImage).toContain('radial-gradient')

  for (const [label, title] of [
    ['设备管理', '设备台账'],
    ['告警', '告警处置'],
    ['MQTT 接入', '主题与消息格式'],
    ['温室空间', '番茄温室模型'],
    ['总览', '运维总览'],
  ]) {
    await page.getByRole('link', { name: label, exact: true }).click()
    await expect(shell).toHaveAttribute('data-ops-theme', 'field')
    await expect(page.locator('.ops-current-title')).toHaveText(label)
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
  }

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('link', { name: '设备管理', exact: true }).click()
  await expect(page.getByRole('heading', { name: '设备台账' })).toBeVisible()
  await expect
    .poll(() => page.locator('.ops-sidebar').evaluate((element) => getComputedStyle(element).transitionDuration))
    .toBe('0s')
  await expect(page.locator('.device-status.is-online > span').first()).not.toHaveCSS(
    'animation-name',
    'ops-status-breathe',
  )

  await page.getByRole('button', { name: '外观设置' }).click()
  for (const [themeName, themeId] of [
    ['田野青绿', 'field'],
    ['日光暖白', 'daylight'],
    ['夜间墨绿', 'night-shift'],
  ]) {
    await page.getByRole('button', { name: `选择主题配色 ${themeName}` }).click()
    await expect(shell).toHaveAttribute('data-ops-theme', themeId)
    const themeTokens = await shell.evaluate((element) => {
      const styles = getComputedStyle(element)
      return {
        page: styles.getPropertyValue('--ops-page').trim(),
        green: styles.getPropertyValue('--ops-green').trim(),
        glass: styles.getPropertyValue('--ops-surface-glass').trim(),
      }
    })
    expect(themeTokens.page).not.toBe('')
    expect(themeTokens.green).not.toBe('')
    expect(themeTokens.glass).not.toBe('')
  }
  await page.getByRole('button', { name: '关闭外观设置' }).click()

  await page.setViewportSize({ width: 390, height: 844 })
  for (const path of [
    '/ops',
    '/ops/devices',
    '/ops/alarms',
    '/ops/integrations/mqtt',
    '/ops/greenhouse',
  ]) {
    await page.goto(path)
    await expect(shell).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      .toBe(true)
    if (path === '/ops/devices') {
      await expect(page.locator('.device-table-scroll')).toHaveCSS('overflow-x', 'auto')
    }
  }

  await page.goto('/demo')
  await expect(page.locator('.ops-shell')).toHaveCount(0)
  await page.goto('/ui-preview')
  await expect(page.locator('.ops-shell')).toHaveCount(0)
})

test('workbench revisits reuse the authorized session and trend snapshot', async ({ page }) => {
  await installAuthenticatedOpsFixture(page)
  let operatorChecks = 0
  let trendQueries = 0
  page.on('request', request => {
    if (request.method() === 'OPTIONS') return
    const url = new URL(request.url())
    if (url.pathname.endsWith('/rpc/current_user_is_operator')) operatorChecks++
    if (url.pathname.endsWith('/sensor_readings') && url.searchParams.has('metric')) trendQueries++
  })
  await page.goto('/ops')
  await expect(page.locator('.trend-chart canvas').first()).toBeVisible()
  await expect.poll(() => trendQueries).toBeGreaterThan(0)
  const initialQueries = trendQueries
  const initialChecks = operatorChecks
  expect(initialChecks).toBeGreaterThan(0)
  for (const [link, heading] of [['设备管理', '设备台账'], ['告警', '告警处置'], ['总览', '运维总览']]) {
    const target = page.getByRole('link', { name: link, exact: true })
    await target.hover()
    await target.evaluate(el => {
      el.addEventListener('click', () => performance.mark('navigation-click'), { once: true })
    })
    await target.click()
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
    const elapsed = await page.evaluate(() => performance.measure('ready', 'navigation-click').duration)
    console.log(link, Math.round(elapsed), 'ms')
  }
  await expect(page.locator('.trend-chart canvas').first()).toBeVisible()
  expect(operatorChecks).toBe(initialChecks)
  expect(trendQueries).toBe(initialQueries)
  await expect(page.getByRole('link', { name: '关于我们' })).toHaveAttribute('href', '/about.html')
})
