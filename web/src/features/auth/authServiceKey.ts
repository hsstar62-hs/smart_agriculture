import type { InjectionKey } from 'vue'
import type { AuthService } from './vueAuthService'

export const authServiceKey: InjectionKey<AuthService> = Symbol('AuthService')
