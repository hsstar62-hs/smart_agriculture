import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockState = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('@/lib/supabase/client', () => ({ supabase: { rpc: mockState.rpc } }))

import { operatorAccessReviewService } from './operatorAccessReviewService'

describe('operatorAccessReviewService', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists applications through the restricted RPC and maps the database rows', async () => {
    mockState.rpc.mockResolvedValueOnce({
      data: [{
        user_id: 'applicant-1',
        email: 'grower@example.test',
        created_at: '2026-12-01T08:30:00Z',
        status: 'pending',
        reviewed_at: null,
      }],
      error: null,
    })

    await expect(operatorAccessReviewService.list()).resolves.toEqual([{
      userId: 'applicant-1',
      email: 'grower@example.test',
      createdAt: '2026-12-01T08:30:00Z',
      status: 'pending',
      reviewedAt: null,
    }])
    expect(mockState.rpc).toHaveBeenCalledWith('list_operator_applications')
  })

  it.each(['approved', 'rejected', 'reopen'] as const)(
    'sends the %s decision and user id to the review RPC',
    async (decision) => {
      mockState.rpc.mockResolvedValueOnce({ data: null, error: null })

      await operatorAccessReviewService.review('applicant-1', decision)

      expect(mockState.rpc).toHaveBeenCalledWith('review_operator_application', {
        p_user_id: 'applicant-1',
        p_decision: decision,
      })
    },
  )

  it('propagates list errors rather than turning them into an empty queue', async () => {
    const error = new Error('administrator permission required')
    mockState.rpc.mockResolvedValueOnce({ data: null, error })

    await expect(operatorAccessReviewService.list()).rejects.toBe(error)
  })

  it('propagates review errors rather than reporting success', async () => {
    const error = new Error('email is not verified')
    mockState.rpc.mockResolvedValueOnce({ data: null, error })

    await expect(operatorAccessReviewService.review('applicant-1', 'approved')).rejects.toBe(error)
  })
})
