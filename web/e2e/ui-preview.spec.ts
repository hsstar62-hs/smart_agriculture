import { expect, test } from '@playwright/test'

test('six preview designs can be opened and returned', async ({ page }) => {
  await page.goto('/ui-preview')

  const chooser = page.getByRole('region', { name: '六套工作台设计方案' })
  await expect(chooser).toBeVisible()
  await expect(chooser.getByRole('button', { name: /进入方案/ })).toHaveCount(6)

  await chooser.getByRole('button', { name: '进入方案 A：Omarchy Dark' }).click()
  await expect(page.getByTestId('preview-workbench')).toHaveAttribute('data-design-id', 'omarchy')
  await expect(page.getByRole('button', { name: '返回六套方案' })).toBeVisible()
  await page.screenshot({ path: 'test-results/ui-preview-workbench.png', fullPage: true })

  await page.getByRole('button', { name: '返回六套方案' }).click()
  await expect(page.getByRole('region', { name: '六套工作台设计方案' })).toBeVisible()
  await expect(page).toHaveURL(/\/ui-preview$/)
})

test('digital twin preview renders the model canvas at a usable size', async ({ page }) => {
  await page.goto('/ui-preview')
  await page.getByRole('button', { name: '进入方案 D：3D Digital Twin' }).click()

  const canvas = page.getByRole('img', { name: '可旋转缩放的番茄温室三维模型' })
  await expect(canvas).toBeVisible()
  await expect(page.locator('.greenhouse-scene-fallback')).toHaveCount(0)
  const bounds = await canvas.boundingBox()
  expect(bounds?.width).toBeGreaterThan(300)
  expect(bounds?.height).toBeGreaterThan(200)
  await page.screenshot({ path: 'test-results/ui-preview-digital-twin.png', fullPage: true })
})

test('preview picker and workbench fit a narrow mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/ui-preview')
  await expect(page.getByRole('region', { name: '六套工作台设计方案' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  await page.getByRole('button', { name: '进入方案 C：Industrial SCADA' }).click()
  await expect(page.getByTestId('preview-workbench')).toHaveAttribute('data-design-id', 'scada')
  await page
    .getByRole('navigation', { name: '运维工作区模块' })
    .getByRole('button', { name: '系统设置 设置' })
    .click()
  await expect(page.getByRole('group', { name: '温室主题配色' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})
