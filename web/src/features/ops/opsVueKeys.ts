import type { InjectionKey } from 'vue'
import type { MqttHealthState } from './useMqttHealthVue'
import type { OpsWorkspaceState } from './useOpsWorkspaceVue'

export const opsWorkspaceKey: InjectionKey<OpsWorkspaceState> = Symbol('OpsWorkspaceState')
export const opsMqttKey: InjectionKey<MqttHealthState> = Symbol('OpsMqttHealthState')
