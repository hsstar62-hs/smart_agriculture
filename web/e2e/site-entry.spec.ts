import { expect, test } from '@playwright/test'

test('home presents CanopyOS and links to the operations app', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await expect(page).toHaveTitle('CanopyOS · 沿着田野，看见生长')
  await expect(page.locator('#main-nav .console-link')).toHaveAttribute('href', '/ops')
  await expect(page.locator('#book')).toHaveCSS('background-image', 'none')
  await expect(page.locator('#book')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  expect(errors).toEqual([])
})

test('operations deep links keep the login and appearance controls', async ({ page }) => {
  await page.goto('/ops/devices')
  await expect(page).toHaveURL(/\/ops\/login$/)
  await expect(page.getByRole('heading', { name: '运维登录', exact: true })).toBeVisible()
  await expect(page.locator('canvas.login-shoal-canvas')).toBeVisible()
  await page.getByLabel('邮箱', { exact: true }).fill('display-check@example.test')
  await page.getByLabel('密码', { exact: true }).fill('not-a-real-password')
  await page.getByRole('button', { name: '切换为夜间主题', exact: true }).click()
  await expect(page.locator('.login-shoal-page')).toHaveAttribute('data-login-theme', 'night-shift')
  await expect(page.getByLabel('密码', { exact: true })).toHaveValue('not-a-real-password')
  await page.getByRole('button', { name: '暂停背景动效', exact: true }).click()
  await page.reload()
  await expect(page.locator('.login-shoal-page')).toHaveAttribute('data-login-theme', 'night-shift')
  await expect(page.getByRole('button', { name: '继续背景动效', exact: true })).toHaveAttribute('aria-pressed', 'true')
})
