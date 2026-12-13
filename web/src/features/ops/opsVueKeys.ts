import type { DashboardSnapshot, Metric, SensorReading, TimeRangeHours } from '../dashboard/types'
import type { InjectionKey } from 'vue'
import type { MqttHealthState } from './useMqttHealthVue'
import type { OpsWorkspaceState } from './useOpsWorkspaceVue'

export const opsWorkspaceKey: InjectionKey<OpsWorkspaceState> = Symbol('OpsWorkspaceState')
export const opsMqttKey: InjectionKey<MqttHealthState> = Symbol('OpsMqttHealthState')

// A new snapshot automatically invalidates its predecessor's trend.
export const recentTrends = new WeakMap<DashboardSnapshot, {
  metric: Metric
  range: TimeRangeHours
  readings: SensorReading[]
}>()
