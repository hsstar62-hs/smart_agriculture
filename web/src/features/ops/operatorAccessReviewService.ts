import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/features/dashboard/types'

export type OperatorApplicationStatus = 'pending' | 'rejected'
export type OperatorReviewDecision = 'approved' | 'rejected' | 'reopen'

export interface OperatorApplication {
  userId: string
  email: string
  createdAt: string
  status: OperatorApplicationStatus
  reviewedAt: string | null
}

type ApplicationRow = Database['public']['Functions']['list_operator_applications']['Returns'][number]

function mapApplication(row: ApplicationRow): OperatorApplication {
  if (row.status !== 'pending' && row.status !== 'rejected') {
    throw new Error('审核列表返回了不支持的申请状态')
  }

  return {
    userId: row.user_id,
    email: row.email,
    createdAt: row.created_at,
    status: row.status,
    reviewedAt: row.reviewed_at,
  }
}

export const operatorAccessReviewService = {
  async list(): Promise<OperatorApplication[]> {
    const { data, error } = await supabase.rpc('list_operator_applications')
    if (error) throw error
    return (data ?? []).map(mapApplication)
  },

  async review(userId: string, decision: OperatorReviewDecision): Promise<void> {
    const { error } = await supabase.rpc('review_operator_application', {
      p_user_id: userId,
      p_decision: decision,
    })
    if (error) throw error
  },
}
