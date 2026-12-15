import { inject, type InjectionKey, type Ref, ref } from 'vue'
import { supabase } from '@/lib/supabase/client'

export const jobNames = {
  admin: '系统管理员',
  grower: '农业技术员',
  device: '设备维护员',
  network: '网络运维员',
  data: '数据管理员',
  director: '园区负责人',
  viewer: '待分岗（只读）',
}
export type Job = keyof typeof jobNames
export const applicants = ['grower', 'device', 'network', 'data', 'director'] as const
export const jobKey: InjectionKey<Ref<Job>> = Symbol('opsJob')
export const useJob = () => inject(jobKey, ref<Job>('viewer'))
export const handlesEnvironment = (j: Job) => j === 'admin' || j === 'grower'
export function visible(j: Job, path: string) {
  if (j === 'admin') return true
  switch (path.toLowerCase().replace(/\/$/, '')) {
    case '/ops/account-review':
    case '/ops/jobs':
      return false
    case '/ops/audit':
      return j === 'data'
    case '/ops/alarms':
    case '/ops/history':
      return ['director', 'grower', 'data', 'viewer'].includes(j)
    case '/ops/greenhouse':
    case '/ops/devices':
      return j !== 'data'
    case '/ops/integrations/mqtt':
      return ['director', 'network', 'data', 'device'].includes(j)
    default:
      return true
  }
}
export interface Member {
  id: string
  name: string | null
  email: string
  requested: string | null
  site: string | null
  note: string | null
  job: Job | null
}
export interface EventRow {
  actor: string
  action: string
  subject: string
  happened: string
}
export async function roster() {
  const { data, error } = await supabase.rpc('ops_roster')
  if (error) throw error
  return data ?? []
}
export async function assign(id: string, job: Job, site: string) {
  const { error } = await supabase.rpc('assign_ops_job', { p_user: id, p_job: job, p_site: site })
  if (error) throw error
}
