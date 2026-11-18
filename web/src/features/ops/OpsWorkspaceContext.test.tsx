import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createGreenhouseSummary } from '../../test/factories'

const apiMocks = vi.hoisted(() => ({ listGreenhouses: vi.fn() }))

vi.mock('../dashboard/api', () => apiMocks)

import { useOpsWorkspace } from './OpsWorkspaceContext'
import { OpsWorkspaceProvider } from './OpsWorkspaceProvider'

function WorkspaceProbe() {
  const { greenhouses, greenhouseId, setGreenhouseId, isLoading, error, retry } = useOpsWorkspace()

  return (
    <section>
      <output aria-label="加载状态">{isLoading ? '加载中' : '已加载'}</output>
      <output aria-label="当前温室">{greenhouseId || '无'}</output>
      <output aria-label="温室数量">{greenhouses.length}</output>
      {error && <p role="alert">{error.message}</p>}
      {greenhouses.map((greenhouse) => (
        <button key={greenhouse.id} onClick={() => setGreenhouseId(greenhouse.id)}>
          选择 {greenhouse.name}
        </button>
      ))}
      <button onClick={retry}>重试</button>
    </section>
  )
}

function renderWorkspace() {
  return render(
    <OpsWorkspaceProvider>
      <WorkspaceProbe />
    </OpsWorkspaceProvider>,
  )
}

const first = createGreenhouseSummary()
const second = createGreenhouseSummary({ id: 'greenhouse-2', name: '运城二号温室' })

beforeEach(() => {
  vi.clearAllMocks()
  apiMocks.listGreenhouses.mockResolvedValue([first, second])
})

describe('operations workspace greenhouse state', () => {
  it('loads greenhouses and selects the first returned greenhouse', async () => {
    let finishLoad!: (result: (typeof first)[]) => void
    apiMocks.listGreenhouses.mockReturnValueOnce(
      new Promise((resolve) => {
        finishLoad = resolve
      }),
    )
    renderWorkspace()

    expect(screen.getByLabelText('加载状态')).toHaveTextContent('加载中')
    finishLoad([first, second])

    await waitFor(() => expect(screen.getByLabelText('当前温室')).toHaveTextContent(first.id))
    expect(screen.getByLabelText('加载状态')).toHaveTextContent('已加载')
  })

  it('shares a selected greenhouse with consumers', async () => {
    const user = userEvent.setup()
    renderWorkspace()
    await screen.findByText('已加载')

    await user.click(screen.getByRole('button', { name: `选择 ${second.name}` }))

    expect(screen.getByLabelText('当前温室')).toHaveTextContent(second.id)
  })

  it('keeps an empty selection when no greenhouses are available', async () => {
    apiMocks.listGreenhouses.mockResolvedValueOnce([])
    renderWorkspace()

    expect(await screen.findByLabelText('温室数量')).toHaveTextContent('0')
    expect(screen.getByLabelText('当前温室')).toHaveTextContent('无')
  })

  it('exposes the original error and retries the request', async () => {
    const user = userEvent.setup()
    apiMocks.listGreenhouses
      .mockRejectedValueOnce(new Error('数据库暂不可用'))
      .mockResolvedValueOnce([first])
    renderWorkspace()

    expect(await screen.findByRole('alert')).toHaveTextContent('数据库暂不可用')
    await user.click(screen.getByRole('button', { name: '重试' }))

    expect(await screen.findByLabelText('当前温室')).toHaveTextContent(first.id)
    expect(apiMocks.listGreenhouses).toHaveBeenCalledTimes(2)
  })
})
