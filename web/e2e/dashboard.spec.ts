import { expect, test } from '@playwright/test'

const greenhouseName = '运城番茄示范温室'

async function expectDashboardSections(page: import('@playwright/test').Page) {
  await expect(page.getByRole('heading', { name: greenhouseName })).toBeVisible()
  await expect(page.getByLabel('空气温度当前值')).toBeVisible()
  await expect(page.getByRole('heading', { name: '环境趋势' })).toBeVisible()
  await expect(page.getByRole('img', { name: '空气温度趋势图' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '设备状态' })).toBeVisible()
  await expect(page.getByText('ZigBee 边缘网关')).toBeVisible()
  await expect(page.getByRole('heading', { name: '告警记录' })).toBeVisible()
}

async function installAuthenticatedOpsFixture(page: import('@playwright/test').Page) {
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
      signal_strength_dbm: -51,
      last_seen_at: recordedAt(0.01),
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
            ? readings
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

test('authenticated ops navigation reports MQTT unavailable without overflow', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installAuthenticatedOpsFixture(page)
  await page.goto('/ops')

  await expect(page.locator('.ops-current-title')).toHaveText('总览')
  await expect(page.locator('.ops-page-title')).toHaveCount(0)
  await expectDashboardSections(page)
  await expect(page.getByRole('navigation', { name: '运维导航' })).toBeVisible()
  await expect(page.getByLabel('温室')).toHaveCount(1)
  await expect(page.getByLabel('场站信息')).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('ops-overview-desktop.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )

  await page.getByRole('link', { name: '设备', exact: true }).click()
  await expect(page.getByRole('heading', { name: '设备台账' })).toBeVisible()
  await expect(page.getByLabel('温室')).toHaveCount(1)
  await expect(page.getByLabel('场站信息')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('ops-devices-desktop.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )

  await page.getByRole('link', { name: '告警', exact: true }).click()
  await expect(page.getByRole('heading', { name: '告警处置' })).toBeVisible()

  await page.getByRole('link', { name: 'MQTT 接入', exact: true }).click()
  await expect(page.locator('.mqtt-status-copy strong')).toHaveText('未知/未连接')
  await expect(page.getByRole('alert')).toContainText('HTTP 503')
  await expect(page.getByText('Broker在线', { exact: true })).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('mqtt-desktop.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.ops-page-title')).toHaveText('MQTT 接入')
  await expectMobileSidebarClosed(page)
  await page.screenshot({ path: testInfo.outputPath('mqtt-mobile.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )

  await page.getByRole('button', { name: '打开导航' }).click()
  await expect(page.getByRole('navigation', { name: '运维导航' })).toBeVisible()
  await page.getByRole('link', { name: '设备', exact: true }).click()
  await expect(page.getByRole('heading', { name: '设备台账' })).toBeVisible()
  await expectMobileSidebarClosed(page)
  await page.screenshot({ path: testInfo.outputPath('ops-devices-mobile.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )

  await page.getByRole('button', { name: '打开导航' }).click()
  await page.getByRole('link', { name: '总览', exact: true }).click()
  await expect(page.locator('.ops-current-title')).toHaveText('总览')
  await expectMobileSidebarClosed(page)
  await page.screenshot({ path: testInfo.outputPath('ops-overview-mobile.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
})
