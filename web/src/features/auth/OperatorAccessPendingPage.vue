<template>
  <main class="login-page access-pending-page">
    <InteractiveLoginBackground />
    <div class="login-shell">
      <header class="login-brand">
        <span aria-hidden="true" class="login-brand-mark"><Sunny /></span>
        <span class="login-brand-copy">
          <strong>运城番茄</strong>
          <small>智慧农业 · 运维入口</small>
        </span>
      </header>

      <div class="access-pending-content">
        <span aria-hidden="true" class="access-pending-mark"><Lock /></span>
        <p class="login-panel-caption">运维权限审核</p>
        <h1>{{ auth.operatorAccessStatus.value === 'unavailable' ? '权限服务暂时不可用' : '邮箱已验证，等待授权' }}</h1>
        <p class="access-pending-copy">
          {{ auth.operatorAccessStatus.value === 'unavailable' ? '当前无法连接权限服务，尚不能确认授权状态。你可以重新检查，或退出并返回登录页。' : '账号已创建，但尚未开通运维权限。管理员审核并授权后，你可以重新检查并进入工作台。' }}
        </p>
        <p v-if="auth.operatorAccessStatus.value === 'unavailable' || errorMessage" class="login-error" role="alert">
          {{ errorMessage || '暂时无法确认授权状态，请稍后重试。' }}
        </p>
        <div class="access-pending-actions">
          <button class="login-submit" :disabled="isChecking" type="button" @click="recheck">
            <span>{{ isChecking ? '正在检查权限' : '重新检查权限' }}</span>
            <ArrowRight aria-hidden="true" />
          </button>
          <button class="access-pending-signout" :disabled="isChecking" type="button" @click="signOut">
            退出登录
          </button>
        </div>
      </div>

      <footer class="login-footer">
        <span>运城番茄智慧农业监测系统</span>
        <span>仅授权运维人员可进入工作台</span>
      </footer>
    </div>
  </main>
</template>

<script setup lang="ts">
import { ArrowRight, Lock, Sunny } from '@element-plus/icons-vue'
import { inject, ref } from 'vue'
import { useRouter } from 'vue-router'
import { authServiceKey } from './authServiceKey'
import InteractiveLoginBackground from './InteractiveLoginBackground.vue'
import '@/features/auth/login.css'

const auth = inject(authServiceKey)
if (!auth) throw new Error('待授权页面未连接认证服务')
const authService = auth

const router = useRouter()
const isChecking = ref(false)
const errorMessage = ref('')

async function recheck() {
  errorMessage.value = ''
  isChecking.value = true
  try {
    const status = await authService.refreshOperatorAccess()
    if (status === 'allowed') await router.replace('/ops')
    else if (status === 'unavailable') errorMessage.value = '暂时无法确认授权状态，请稍后重试。'
  } catch {
    errorMessage.value = '暂时无法确认授权状态，请稍后重试。'
  } finally {
    isChecking.value = false
  }
}

async function signOut() {
  isChecking.value = true
  try {
    await authService.signOut()
    await router.replace('/ops/login')
  } catch {
    errorMessage.value = '退出登录失败，请稍后重试。'
  } finally {
    isChecking.value = false
  }
}
</script>
