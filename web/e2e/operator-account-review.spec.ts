import { expect, test, type Page, type Route } from '@playwright/test'

const user = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'admin@example.test',
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: {},
  created_at: '2026-12-01T07:00:00Z',
  updated_at: '2026-12-01T07:00:00Z',
  is_anonymous: false,
}

const pendingApplication = {
  user_id: '33333333-3333-4333-8333-333333333333',
  email: 'grower@example.test',
  created_at: '2026-12-01T08:30:00Z',
  status: 'pending',
  reviewed_at: null,
}

const greenhouse = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  code: 'TEST-OPS',
  name: '浏览器审核测试温室',
  province: '山西省',
  city: '运城市',
  crop: '番茄',
  area_m2: 656,
  is_demo: true,
}

async function jsonResponse(route: Route, body: unknown) {
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
    body: JSON.stringify(body),
  })
}

async function setUpAdminView(page: Page, job = 'admin') {
  const expiresAt = Math.floor(Date.now() / 1000) + 3_600
  const now = new Date().toISOString()
  await page.addInitScript(({ expiration, sessionUser }) => {
    localStorage.setItem('sb-127-auth-token', JSON.stringify({
      access_token: 'eyJhbGciOiJub25lIn0.eyJzdWIiOiIxMTExMTExMS0xMTExLTQxMTEtODExMS0xMTExMTExMTExMTEifQ.',
      token_type: 'bearer',
      expires_in: 3_600,
      expires_at: expiration,
      refresh_token: 'browser-test-refresh-token',
      user: sessionUser,
    }))
  }, { expiration: expiresAt, sessionUser: user })

  const history: {stage:number,at:string,job:string,action:string,note:string}[]=[]
  let stage=0
  let scenario=''
  let applications = [pendingApplication]
  const reviewRequests: Array<{ p_user_id: string; p_decision: string }> = []

  await page.route('**/rest/v1/**', async (route) => {
    const request = route.request()
    const pathname = new URL(request.url()).pathname
    if (request.method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'GET, POST, OPTIONS',
          'access-control-allow-headers': '*',
        },
      })
      return
    }

    if(pathname.endsWith('/rpc/ops_drill_action')){
      const body=request.postDataJSON()
      if(body.p_action==='start')scenario=body.p_scenario
      else stage++
      history.push({stage,at:now,job,action:body.p_action,note:body.p_note})
      return jsonResponse(route,null)
    }
    if(pathname.endsWith('/rpc/ops_drill_feed')){
      return jsonResponse(route,history.length?[{stage,scenario,history,id:greenhouse.id,site:greenhouse.id,closed:stage===6?now:null,started:now,paused:false}]:[])
    }
    if (pathname.endsWith('/rpc/ops_job') || pathname.endsWith('/rpc/ops_drill_feed') || pathname.endsWith('/rpc/ops_roster') || pathname.endsWith('/alarms')) {
      const answer = pathname.endsWith('/ops_job') ? job : pathname.endsWith('/ops_roster') ? [{id:'33333333-3333-4333-8333-333333333333',requested:'grower'}] : []
      return route.fulfill({status:200,json:answer,headers:{'access-control-allow-origin':'*'}})
    }
    if (pathname.endsWith('/rpc/current_user_is_operator') || pathname.endsWith('/rpc/current_user_is_operator_admin')) {
      await jsonResponse(route, !pathname.includes('_admin')||job==='admin')
    } else if (pathname.endsWith('/rpc/list_operator_applications')) {
      await jsonResponse(route, applications)
    } else if (pathname.endsWith('/rpc/review_operator_application') || pathname.endsWith('/rpc/assign_ops_job')) {
      const body = request.postDataJSON() as { p_user_id: string; p_decision: string }
      reviewRequests.push(body)
      applications = applications.filter(({ user_id }) => user_id !== (request.postDataJSON().p_user ?? body.p_user_id))
      await route.fulfill({
        status: 204,
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      })
    } else if (pathname.endsWith('/greenhouses')) {
      await jsonResponse(route, [greenhouse])
    } else {
      await route.fulfill({ status: 404, body: 'Unexpected browser-test request' })
    }
  })

  await page.route('**/api/mqtt/healthz', async (route) => {
    await jsonResponse(route, {
      status: 'ok',
      brokerConnected: true,
      ingestDegraded: false,
      startedAt: now,
      lastMessageAt: now,
      lastMessageDeviceCode: 'TEST-NODE',
      acceptedCount: 1,
      rejectedCount: 0,
    })
  })

  return reviewRequests
}

test('administrator reviews an application on desktop', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const reviewRequests = await setUpAdminView(page)
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/ops/account-review')

  await expect(page.getByRole('link', { name: '账号审核' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '账号审核' })).toBeVisible()
  await expect(page.getByRole('table', { name: '待审核申请列表' })).toContainText('grower@example.test')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: '/tmp/operator-account-review-desktop.png', fullPage: true })

  await page.getByRole('button', { name: '批准并开通运维：grower@example.test' }).click()
  await expect(page.locator('.account-review-feedback.is-success')).toContainText(
    '已批准 grower@example.test',
  )
  expect(reviewRequests).toEqual([{
    p_user: pendingApplication.user_id,
    p_job: 'grower',p_site:greenhouse.id,
  }])
  expect(errors).toEqual([])
})

test('administrator can review from a narrow phone viewport without horizontal overflow', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const reviewRequests = await setUpAdminView(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/ops/account-review')

  await expect(page.getByRole('list', { name: '待审核申请列表' })).toContainText('grower@example.test')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: '/tmp/operator-account-review-mobile.png', fullPage: true })

  await page.getByRole('button', { name: '拒绝申请：grower@example.test' }).click()
  await expect(page.locator('.account-review-feedback.is-success')).toContainText(
    '已拒绝 grower@example.test',
  )
  expect(reviewRequests).toEqual([{
    p_user_id: pendingApplication.user_id,
    p_decision: 'rejected',
  }])
  expect(errors).toEqual([])
})

test('grower follows a high temperature drill across pages and closes it',async({page})=>{
 const errors:string[]=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await setUpAdminView(page,'grower')
 await page.setViewportSize({width:1440,height:920})
 await page.goto('/ops/drills')
 await expect(page.getByRole('link',{name:'岗位管理'})).toHaveCount(0)
 await expect(page.locator('.dr-config option')).toHaveCount(6)
 const press=async(name:string)=>page.getByRole('button',{name,exact:true}).click({timeout:4000})
 await press('开始模拟')
 await press('下一阶段')
 await press('下一阶段')
 const bar=page.getByRole('alert',{name:'强预警'})
 await expect(bar).toContainText('预警')
 await press('下一阶段')
 await expect(bar).toContainText('38 °C')
 await page.screenshot({path:'/tmp/drill-desktop.png'})
 await page.goto('/ops/drills')
 await expect(bar).toContainText('严重告警')
 await page.setViewportSize({width:390,height:844})
 await page.screenshot({path:'/tmp/drill-mobile.png',fullPage:true})
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
 await press('确认告警')
 await expect(bar).toContainText('处置中')
 await press('模拟恢复')
 await expect(bar).toHaveCount(0)
 await page.getByLabel('处理措施').fill('通风后复核温度')
 await press('解决并归档')
 await expect(page.locator('summary')).toContainText('已解决')
 expect(errors).toEqual([])
})
test('director can observe drills without controls',async({page})=>{
 await setUpAdminView(page,'director')
 await page.goto('/ops/drills')
 await expect(page.getByText('只读观察')).toBeVisible()
 await expect(page.getByRole('button',{name:'开始模拟'})).toHaveCount(0)
})
