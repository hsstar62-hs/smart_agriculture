import { expect, test, type Page } from '@playwright/test'

type AlarmFixture = {
  id: string
  greenhouse_id: string
  device_id: string | null
  metric: 'air_temperature' | 'soil_moisture'
  severity: 'warning' | 'critical'
  title: string
  details: string
  actual_value: number
  threshold_value: number
  status: 'open' | 'acknowledged' | 'resolved'
  opened_at: string
  acknowledged_at: string | null
  acknowledged_by: string | null
  resolved_at: string | null
  created_at: string
  source: 'rule' | 'simulated'
  deleted_at: string | null
  deleted_by: string | null
}

async function installFixture(page: Page, isAdmin: boolean) {
  await page.addInitScript(() => {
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
        email: 'alarms-e2e@example.test',
        app_metadata: { provider: 'email', providers: ['email'] },
        user_metadata: {},
        created_at: '2026-01-01T00:00:00.000Z',
      },
    })
    localStorage.setItem('sb-127-auth-token', session)
    localStorage.setItem('sb-ebsxgelffzaykdizmnnt-auth-token', session)
  })

  const greenhouseId = 'greenhouse-alarms-e2e'
  const now = Date.now()
  const fixtureAlarm = (index: number): AlarmFixture => {
    const openedAt = new Date(now - index * 60_000).toISOString()
    const resolvedSimulated = index >= 7
    return {
      id: resolvedSimulated ? `resolved-simulated-e2e-${index}` : `alarm-${index}`,
      greenhouse_id: greenhouseId,
      device_id: null,
      metric: resolvedSimulated ? 'soil_moisture' : 'air_temperature',
      severity: 'warning',
      title: resolvedSimulated ? `已处理模拟土壤告警 ${index + 1}` : `温室温度告警 ${index + 1}`,
      details: 'E2E 模拟记录，不代表真实环境变化。',
      actual_value: resolvedSimulated ? 32.1 : 33.2,
      threshold_value: 32,
      status: resolvedSimulated ? 'resolved' : 'open',
      opened_at: openedAt,
      acknowledged_at: null,
      acknowledged_by: null,
      resolved_at: resolvedSimulated ? openedAt : null,
      created_at: openedAt,
      source: resolvedSimulated ? 'simulated' : 'rule',
      deleted_at: null,
      deleted_by: null,
    }
  }
  const alarms = Array.from({ length: 9 }, (_, index) => fixtureAlarm(index))
  let nextGeneratedIndex = 0

  await page.route('**/rest/v1/**', async (route) => {
    const request = route.request()
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'content-range, range-unit, content-location',
    }
    if (request.method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          ...headers,
          'access-control-allow-methods': 'GET,POST,OPTIONS',
          'access-control-allow-headers': '*',
        },
      })
      return
    }

    const url = new URL(request.url())
    const pathname = url.pathname
    if (pathname.endsWith('/rpc/ops_job') || pathname.endsWith('/rpc/ops_drill_feed') || pathname.endsWith('/rpc/ops_roster')) {
      const answer = pathname.endsWith('/ops_job') ? (isAdmin?'admin':'grower') : pathname.endsWith('/ops_roster') ? [{id:'33333333-3333-4333-8333-333333333333',requested:'grower'}] : []
      return route.fulfill({status:200,json:answer,headers:{'access-control-allow-origin':'*'}})
    }
    if (pathname.endsWith('/rpc/current_user_is_operator')) {
      await route.fulfill({ status: 200, headers, contentType: 'application/json', body: 'true' })
      return
    }
    if (pathname.endsWith('/rpc/current_user_is_operator_admin')) {
      await route.fulfill({
        status: 200,
        headers,
        contentType: 'application/json',
        body: String(isAdmin),
      })
      return
    }
    if (pathname.endsWith('/rpc/create_simulated_alarm')) {
      const id = `generated-simulated-${++nextGeneratedIndex}`
      alarms.unshift({
        ...fixtureAlarm(0),
        id,
        title: '空气温度模拟告警',
        source: 'simulated',
        opened_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      })
      await route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(id) })
      return
    }
    if (pathname.endsWith('/rpc/soft_delete_simulated_alarm')) {
      const body = request.postDataJSON() as { p_alarm_id: string }
      const target = alarms.find((alarm) => alarm.id === body.p_alarm_id)
      if (target) target.deleted_at = new Date().toISOString()
      await route.fulfill({
        status: 200,
        headers,
        contentType: 'application/json',
        body: JSON.stringify(target?.deleted_at ?? new Date().toISOString()),
      })
      return
    }
    if (pathname.endsWith('/rpc/restore_simulated_alarm')) {
      const body = request.postDataJSON() as { p_alarm_id: string }
      const target = alarms.find((alarm) => alarm.id === body.p_alarm_id)
      if (target) target.deleted_at = null
      await route.fulfill({ status: 200, headers, contentType: 'application/json', body: 'null' })
      return
    }

    const table = pathname.split('/').at(-1)
    if (table === 'greenhouses') {
      const greenhouse = {
        id: greenhouseId,
        code: 'YC-TOMATO-01',
        name: '运城番茄示范温室',
        province: '山西省',
        city: '运城市',
        crop: '番茄',
        area_m2: 1200,
        responsible_person: '运维值守员',
        created_at: '2026-01-01T00:00:00.000Z',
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
        updated_at: new Date().toISOString(),
      }
      await route.fulfill({
        status: 200,
        headers,
        contentType: 'application/json',
        body: JSON.stringify(
          request.headers().accept?.includes('application/vnd.pgrst.object+json')
            ? greenhouse
            : [greenhouse],
        ),
      })
      return
    }
    if (table === 'devices' || table === 'sensor_readings') {
      await route.fulfill({ status: 200, headers, contentType: 'application/json', body: '[]' })
      return
    }
    if (table === 'alarms') {
      const visible = alarms.filter((alarm) => alarm.deleted_at === null)
      const status = url.searchParams.get('status')?.replace(/^eq\./, '')
      const severity = url.searchParams.get('severity')?.replace(/^eq\./, '')
      const filtered = visible.filter(
        (alarm) => (!status || alarm.status === status) && (!severity || alarm.severity === severity),
      )
      const [rangeStart, rangeEnd] = (request.headers().range ?? '0-6').split('-').map(Number)
      const first = Number(url.searchParams.get('offset') ?? rangeStart ?? 0)
      const limit = Number(url.searchParams.get('limit') ?? (rangeEnd ?? 6) - first + 1)
      const rows = filtered.slice(first, first + limit)
      const final = Math.max(first, first + rows.length - 1)
      await route.fulfill({
        status: 200,
        headers: {
          ...headers,
          'content-range': `${first}-${final}/${filtered.length}`,
          'range-unit': 'items',
        },
        contentType: 'application/json',
        body: JSON.stringify(rows),
      })
      return
    }
    await route.fulfill({ status: 200, headers, contentType: 'application/json', body: '[]' })
  })
  await page.route('**/api/mqtt/healthz', (route) =>
    route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"offline"}' }),
  )
}

test('administrator can page, undo a simulated deletion, and generate a simulated alarm', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('dialog', (dialog) => dialog.accept())
  await page.setViewportSize({ width: 1440, height: 900 })
  await installFixture(page, true)
  await page.goto('/ops/alarms')
  await expect(page.getByRole('heading', { name: '告警处置' })).toBeVisible()
  await expect(page.locator('.alarm-row')).toHaveCount(7)

  await page.getByRole('button', { name: '下一页' }).click()
  await expect(page.getByLabel('告警分页信息')).toHaveText('第 2 / 2 页')
  await expect(page.getByText('已处理模拟土壤告警 8')).toBeVisible()
  await page.getByRole('button', { name: '删除模拟告警 resolved-simulated-e2e-7' }).click()
  await expect(page.getByText('已处理模拟土壤告警 9')).toBeVisible()
  await page.getByRole('button', { name: '删除模拟告警 resolved-simulated-e2e-8' }).click()
  await expect(page.getByRole('status')).toContainText('撤销')
  await page.getByRole('button', { name: '撤销删除模拟告警' }).click()
  await expect(page.getByText('已处理模拟土壤告警 8')).toBeVisible()
  await expect(page.getByRole('button', { name: '撤销删除模拟告警' })).toBeVisible()
  await page.getByRole('button', { name: '撤销删除模拟告警' }).click()
  await expect(page.getByText('已处理模拟土壤告警 9')).toBeVisible()

  await page.getByRole('button', { name: '生成模拟告警' }).click()
  await expect(page.getByText('空气温度模拟告警')).toBeVisible()
  await expect(page.locator('.alarm-source')).toContainText('模拟生成')
  await page.locator('.ops-alarm-generate').hover()
  await expect(page.locator('.ops-alarm-generate')).not.toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await page.screenshot({ path: testInfo.outputPath('alarms-desktop.png'), fullPage: true })

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.ops-alarm-generate')).toHaveCSS('min-height', '42px')
  await expect(page.locator('.ops-alarm-generate svg')).toHaveCSS('width', '16px')
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true)
  await page.screenshot({ path: testInfo.outputPath('alarms-mobile.png'), fullPage: true })
  expect(errors).toEqual([])
})

test('non-admin operator cannot see the simulated alarm generation action', async ({ page }) => {
  await installFixture(page, false)
  await page.goto('/ops/alarms')
  await expect(page.getByRole('heading', { name: '告警处置' })).toBeVisible()
  await expect(page.getByRole('button', { name: '生成模拟告警' })).toHaveCount(0)
})
