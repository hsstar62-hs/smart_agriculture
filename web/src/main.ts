import { jobKey, type Job } from './features/ops/jobs'
import { createApp, ref } from 'vue'
import { createAuthService } from './features/auth/vueAuthService'
import { authServiceKey } from './features/auth/authServiceKey'
import { createVueRouter } from './app/router'
import App from './App.vue'
import './index.css'

const authService = createAuthService()
const job = ref<Job>('viewer')
const router = createVueRouter(authService, undefined, job)
const app = createApp(App)
app.provide(jobKey, job)
app.provide(authServiceKey, authService)
app.use(router)
app.onUnmount(() => authService.dispose())
app.mount('#app')
