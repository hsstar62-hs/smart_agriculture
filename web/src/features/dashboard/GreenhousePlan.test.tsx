import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { GreenhousePlan } from './GreenhousePlan'

describe('greenhouse plan', () => {
  it('shows the measured greenhouse dimensions and marks point locations as estimates', () => {
    render(<GreenhousePlan />)

    expect(screen.getByRole('heading', { name: '大棚平面图' })).toBeInTheDocument()
    expect(screen.getByText('东西向 80m · 棚内净宽 8.2m')).toBeInTheDocument()
    expect(screen.getByText('估算点位 · 非现场安装状态')).toBeInTheDocument()
    expect(screen.getByText('纵向放大示意')).toBeInTheDocument()
  })

  it('filters estimated points by their operational category', async () => {
    const user = userEvent.setup()
    render(<GreenhousePlan />)

    expect(screen.getAllByRole('button', { name: /估算点位/ })).toHaveLength(23)

    await user.click(screen.getByRole('button', { name: '控制设备 13' }))

    expect(screen.getAllByRole('button', { name: /估算点位/ })).toHaveLength(13)
    expect(screen.getByRole('button', { name: /灌溉分区阀 V1/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /环境监测节点 E1/ })).not.toBeInTheDocument()
  })

  it('shows a selected point purpose and estimated coordinates without live status', async () => {
    const user = userEvent.setup()
    render(<GreenhousePlan />)

    await user.click(screen.getByRole('button', { name: /环境监测节点 E1/ }))

    const details = screen.getByRole('complementary', { name: '估算点位详情' })
    expect(within(details).getByText('空气温度、湿度与光照')).toBeInTheDocument()
    expect(within(details).getByText('沿东西方向约 10m · 第2垄')).toBeInTheDocument()
    expect(within(details).getByText(/位置待现场确认/)).toBeInTheDocument()
    expect(within(details).queryByText('在线')).not.toBeInTheDocument()
  })

  it('exposes point filters as a labelled group and keeps all positions accessible', () => {
    render(<GreenhousePlan />)

    expect(screen.getByRole('group', { name: '点位类别' })).toBeInTheDocument()
    expect(
      screen.getByRole('group', { name: '温室俯视布局，长度方向80米，净宽方向8.2米' }),
    ).toBeInTheDocument()
  })
})
