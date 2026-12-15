import { computed, ref, watch, type InjectionKey, type Ref } from 'vue'
import { supabase } from '@/lib/supabase/client'
import type { Job } from './jobs'
import type { Alarm } from '../dashboard/types'
interface Scenario {
  team: Job | 'joint'
  title: string
  unit: string
  values: number[]
  advice: string
}
export const scenarios: Record<string, Scenario> = {
  hot: {
    team: 'grower',
    title: '持续高温',
    unit: '°C',
    values: [24, 30, 32, 38, 38, 27, 27],
    advice: '检查通风口，复核冠层温度',
  },
  cold: {
    team: 'grower',
    title: '低温',
    unit: '°C',
    values: [21, 16, 12, 6, 6, 20, 20],
    advice: '检查保温覆盖与夜间温度',
  },
  humid: {
    team: 'grower',
    title: '湿度过高',
    unit: '%',
    values: [60, 75, 85, 96, 96, 65, 65],
    advice: '复核湿度探头与通风记录',
  },
  dry: {
    team: 'grower',
    title: '土壤缺水',
    unit: '%',
    values: [42, 38, 35, 24, 24, 41, 41],
    advice: '复核根区水分与灌溉记录',
  },
  dark: {
    team: 'grower',
    title: '光照不足',
    unit: 'lx',
    values: [21000, 13000, 5000, 1200, 1200, 18000, 18000],
    advice: '检查遮阳与光照探头',
  },
  offline: {
    team: 'device',
    title: '传感器离线',
    unit: '分钟未上报',
    values: [0, 1, 5, 15, 15, 0, 0],
    advice: '检查供电及采样记录',
  },
  drift: {
    team: 'device',
    title: '读数漂移',
    unit: '°C 偏差',
    values: [0, 1, 3, 8, 8, 0, 0],
    advice: '对照标准温度计核验传感器',
  },
  broker: {
    team: 'network',
    title: 'MQTT 连接中断',
    unit: '次重连',
    values: [0, 1, 3, 9, 9, 0, 0],
    advice: '核对桥接服务的连接状态',
  },
  gateway: {
    team: 'network',
    title: '网关离线',
    unit: '分钟无心跳',
    values: [0, 2, 6, 15, 15, 0, 0],
    advice: '检查供电与最后心跳时间',
  },
  lag: {
    team: 'network',
    title: '消息延迟',
    unit: '秒',
    values: [1, 5, 30, 90, 90, 1, 1],
    advice: '核对采集与接收时间',
  },
  missing: {
    team: 'data',
    title: '采样缺失',
    unit: '条缺失',
    values: [0, 1, 4, 10, 10, 0, 0],
    advice: '比对采样序列和入库记录',
  },
  repeat: {
    team: 'data',
    title: '重复上报',
    unit: '条重复',
    values: [0, 1, 3, 8, 8, 0, 0],
    advice: '核对消息编号与发布源',
  },
  compound: {
    team: 'joint',
    title: '高温与缺水',
    unit: '°C',
    values: [24, 30, 32, 38, 38, 27, 27],
    advice: '联合复核通风、根区水分和设备状态',
  },
}
export const steps = ['正常', '变化中', '预警', '严重告警', '处置中', '恢复待核', '已解决']
export const actionLabels: Record<string, string> = {
  start: '开始模拟',
  advance: '推进',
  pause: '暂停',
  resume: '继续',
  ack: '确认告警',
  recover: '模拟恢复',
  finish: '解决并归档',
  stop: '终止演练',
}
export interface Drill {
  id: string
  site: string
  scenario: string
  stage: number
  paused: boolean
  started: string
  closed: string | null
  history: Array<{ at: string; job: Job; action: string; stage: number; note: string }>
}
export function valueAt(key: string, stage: number) {
  const s = scenarios[key]
  return (
    s.values[stage] +
    ' ' +
    s.unit +
    (key === 'compound' ? ' / 土壤 ' + scenarios.dry.values[stage] + '%' : '')
  )
}
export function useDrills(site: Ref<string>, job: Ref<Job>) {
  const records = ref<Drill[]>([]),
    busy = ref(false),
    error = ref(''),
    critical = ref<Alarm | null>(null)
  const current = computed(() => records.value.find((d) => !d.closed))
  const editable = computed(() => !['viewer', 'director'].includes(job.value))
  let request = 0,
    alarmRequest = 0
  async function refreshCritical() {
    const id = site.value,
      rev = ++alarmRequest
    if (!id || !['grower', 'admin', 'director', 'viewer'].includes(job.value)) return
    const { data, error: failure } = await supabase
      .from('alarms')
      .select('*')
      .eq('greenhouse_id', id)
      .eq('severity', 'critical')
      .eq('status', 'open')
      .is('deleted_at', null)
      .order('opened_at', { ascending: false })
      .limit(1)
    if (rev === alarmRequest && !failure)
      critical.value = data?.find((a) => a.severity === 'critical' && a.status === 'open') ?? null
  }
  async function refresh() {
    const id = site.value,
      rev = ++request
    if (!id) return
    const result = await supabase.rpc('ops_drill_feed', { p_site: id })
    if (rev !== request) return
    if (result.error) {
      error.value = '演练状态未能同步，请刷新重试。'
      return
    }
    records.value = result.data ?? []
    if (error.value.startsWith('演练状态')) error.value = ''
  }
  async function act(action: string, key = '', note = '') {
    if (busy.value || !editable.value || !site.value) return
    busy.value = true
    error.value = ''
    const d = current.value,
      id = site.value
    try {
      const result = await supabase.rpc('ops_drill_action', {
        p_site: id,
        p_action: action,
        p_scenario: key,
        p_id: d?.id ?? null,
        p_version: d?.history.length ?? 0,
        p_note: note,
      })
      if (id !== site.value) return
      if (result.error)
        error.value =
          result.error.code === '23505'
            ? '本温室已有岗位正在演练，请结束后再试。'
            : '操作未完成，请核对岗位或最新演练进度。'
      await refresh()
    } finally {
      busy.value = false
    }
  }
  watch(
    [site, job],
    ([id], _, clean) => {
      request++
      records.value = []
      critical.value = null
      error.value = ''
      if (!id) return
      let active = true
      async function poll() {
        if (!active || document.hidden) return
        if (!busy.value) void refresh()
        void refreshCritical()
      }
      void poll()
      const timer = setInterval(poll, 12000)
      document.addEventListener('visibilitychange', poll)
      clean(() => {
        active = false
        request++
        alarmRequest++
        clearInterval(timer)
        document.removeEventListener('visibilitychange', poll)
      })
    },
    { immediate: true },
  )
  return { records, current, critical, editable, act, refresh, refreshCritical, busy, error }
}
export const drillsKey: InjectionKey<ReturnType<typeof useDrills>> = Symbol('drills')
