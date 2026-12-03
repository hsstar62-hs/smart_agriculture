import { expect, test } from '@playwright/test'
import { installPublicDemoFixture } from './demo-fixture'

test('Vue app renders the public demo dashboard', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') pageErrors.push(message.text())
  })

  await installPublicDemoFixture(page)
  await page.goto('/demo')

  await expect(page.getByRole('heading', { name: '运城番茄示范温室' })).toBeVisible()
  await expect(page.getByLabel('空气温度当前值')).toBeVisible()
  await expect(page.locator('.trend-chart')).toBeVisible()
  expect(pageErrors).toEqual([])
})

test('Vue login preserves accessible fields and responsive layout', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })

  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/ops/login')

  await expect(page.getByRole('heading', { name: '运维登录' })).toBeVisible()
  await expect(page.locator('canvas.login-pixel-canvas')).toBeVisible()
  await expect(page.getByLabel('邮箱')).toHaveAttribute('autocomplete', 'username')
  const loginIcons = page.locator('.login-page svg')
  await expect(loginIcons).toHaveCount(6)
  const iconSizes = await loginIcons.evaluateAll((icons) =>
    icons.map((icon) => {
      const { width, height } = icon.getBoundingClientRect()
      return { width, height }
    }),
  )
  expect(iconSizes.every(({ width, height }) => width <= 24 && height <= 24)).toBe(true)
  const password = page.locator('input[name="password"]')
  await expect(password).toHaveAttribute('autocomplete', 'current-password')
  await password.fill('tomato-secret')
  await page.getByRole('button', { name: '显示密码' }).click()
  await expect(password).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: '隐藏密码' }).click()
  await expect(password).toHaveAttribute('type', 'password')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  expect(errors).toEqual([])
})
