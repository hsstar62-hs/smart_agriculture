import { supabase } from '../../lib/supabase/client'
import { isLoopbackSupabaseUrl } from '../../lib/supabase/guards'
import { invalidateDashboardCache } from '../dashboard/api'
import { validateGreenhouseLayout } from '../greenhouse/layout'
import type { GreenhouseLayoutInput, LayoutIssue } from '../greenhouse/types'

export { loadGreenhouseModel } from '../greenhouse/api'
export { isLoopbackSupabaseUrl } from '../../lib/supabase/guards'

export class GreenhouseLayoutValidationError extends Error {
  readonly issues: LayoutIssue[]

  constructor(issues: LayoutIssue[]) {
    super('温室布局存在无效尺寸或点位，请检查标记字段。')
    this.name = 'GreenhouseLayoutValidationError'
    this.issues = issues
  }
}

export class GreenhouseLayoutSaveError extends Error {
  readonly code: string | undefined

  constructor(message: string, code?: string) {
    super(message)
    this.name = 'GreenhouseLayoutSaveError'
    this.code = code
  }
}

export async function saveGreenhouseLayout(
  greenhouseId: string,
  input: GreenhouseLayoutInput,
): Promise<void> {
  if (!isLoopbackSupabaseUrl(import.meta.env.VITE_SUPABASE_URL)) {
    throw new Error('温室布局只能保存到本地 Supabase。')
  }
  const issues = validateGreenhouseLayout(input)
  if (issues.length > 0) throw new GreenhouseLayoutValidationError(issues)

  const { error } = await supabase.rpc('save_demo_greenhouse_layout', {
    p_greenhouse_id: greenhouseId,
    p_layout: input,
  })
  if (error) throw new GreenhouseLayoutSaveError(error.message, error.code)
  invalidateDashboardCache()
}
