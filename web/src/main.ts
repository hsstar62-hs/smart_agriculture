import { createApp } from 'vue'
import { createAuthService } from './features/auth/vueAuthService'
import { authServiceKey } from './features/auth/authServiceKey'
import { createVueRouter } from './app/router'
import App from './App.vue'
import './index.css'

const authService = createAuthService()
const router = createVueRouter(authService)
const app = createApp(App)
app.provide(authServiceKey, authService)
app.use(router)
app.onUnmount(() => authService.dispose())
app.mount('#app')
