import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockService = vi.hoisted(() => ({ list: vi.fn(), review: vi.fn() }))
vi.mock('./operatorAccessReviewService', () => ({ operatorAccessReviewService: mockService }))

import OperatorAccessReviewPage from './OperatorAccessReviewPage.vue'

const applications = [
  {
    userId: 'applicant-pending',
    email: 'grower@example.test',
    createdAt: '2026-12-01T08:30:00Z',
    status: 'pending' as const,
    reviewedAt: null,
  },
  {
    userId: 'applicant-rejected',
    email: 'grower2@example.test',
    createdAt: '2026-11-30T09:00:00Z',
    status: 'rejected' as const,
    reviewedAt: '2026-11-30T10:00:00Z',
  },
]

function renderPage() {
  return mount(OperatorAccessReviewPage)
}

describe('OperatorAccessReviewPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockService.list.mockResolvedValue(applications)
    mockService.review.mockResolvedValue(undefined)
  })

  it('shows loading feedback before rendering the pending queue', async () => {
    let resolveApplications!: (value: typeof applications) => void
    mockService.list.mockReturnValueOnce(new Promise((resolve) => {
      resolveApplications = resolve
    }))
    const wrapper = renderPage()

    expect(wrapper.get('[role="status"]').text()).toContain('正在加载账号申请')
    resolveApplications(applications)
    await flushPromises()

    expect(wrapper.get('[aria-label="待审核申请列表"]').text()).toContain('grower@example.test')
    wrapper.unmount()
  })

  it('switches between pending and rejected applications', async () => {
    const wrapper = renderPage()
    await flushPromises()

    expect(wrapper.get('[aria-label="待审核申请列表"]').text()).toContain('grower@example.test')
    expect(wrapper.get('[aria-label="待审核申请列表"]').text()).not.toContain('grower2@example.test')

    const rejectedTab = wrapper.get('button[aria-label="已拒绝 1 项"]')
    await rejectedTab.trigger('click')

    expect(wrapper.get('[aria-label="已拒绝申请列表"]').text()).toContain('grower2@example.test')
    expect(wrapper.find('[aria-label="待审核申请列表"]').exists()).toBe(false)
    expect(rejectedTab.attributes('aria-pressed')).toBe('true')
    wrapper.unmount()
  })

  it('shows a clear empty state when there are no applications', async () => {
    mockService.list.mockResolvedValueOnce([])
    const wrapper = renderPage()
    await flushPromises()

    expect(wrapper.get('[role="status"]').text()).toContain('当前没有待审核申请')
    wrapper.unmount()
  })

  it('shows load failures and retries the request', async () => {
    mockService.list
      .mockRejectedValueOnce(new Error('审核列表暂不可用'))
      .mockResolvedValueOnce(applications)
    const wrapper = renderPage()
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('审核列表暂不可用')
    await wrapper.get('button[aria-label="重试加载审核列表"]').trigger('click')
    await flushPromises()

    expect(mockService.list).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[aria-label="待审核申请列表"]').text()).toContain('grower@example.test')
    wrapper.unmount()
  })

  it.each([
    ['批准并开通运维：grower@example.test', 'pending', 'applicant-pending', 'approved'],
    ['拒绝申请：grower@example.test', 'pending', 'applicant-pending', 'rejected'],
    ['重新开放申请：grower2@example.test', 'rejected', 'applicant-rejected', 'reopen'],
  ] as const)('sends the %s action and reports success', async (buttonName, tab, userId, decision) => {
    const wrapper = renderPage()
    await flushPromises()
    if (tab === 'rejected') {
      await wrapper.get('button[aria-label="已拒绝 1 项"]').trigger('click')
    }

    await wrapper.get(`button[aria-label="${buttonName}"]`).trigger('click')
    await flushPromises()

    expect(mockService.review).toHaveBeenCalledWith(userId, decision)
    expect(wrapper.get('.account-review-feedback.is-success').text()).toContain(
      decision === 'approved' ? '已批准' : decision === 'rejected' ? '已拒绝' : '已重新开放',
    )
    wrapper.unmount()
  })

  it('shows review errors and ignores duplicate clicks while a decision is pending', async () => {
    let finishReview!: (value: undefined) => void
    mockService.review.mockReturnValueOnce(new Promise((resolve) => {
      finishReview = resolve
    }))
    const wrapper = renderPage()
    await flushPromises()
    const button = wrapper.get('.account-review-table-wrap button[aria-label^="批准并开通运维"]')

    await button.trigger('click')
    await button.trigger('click')

    expect(mockService.review).toHaveBeenCalledOnce()
    expect((button.element as HTMLButtonElement).disabled).toBe(true)
    finishReview(undefined)
    await flushPromises()
    wrapper.unmount()

    mockService.list.mockResolvedValueOnce(applications)
    mockService.review.mockRejectedValueOnce(new Error('审核操作失败'))
    const failedWrapper = renderPage()
    await flushPromises()
    await failedWrapper.get('.account-review-table-wrap button[aria-label^="拒绝申请"]')
      .trigger('click')
    await flushPromises()

    expect(failedWrapper.get('[role="alert"]').text()).toContain('审核操作失败')
    expect(failedWrapper.find('.account-review-feedback.is-success').exists()).toBe(false)
    failedWrapper.unmount()
  })
})
