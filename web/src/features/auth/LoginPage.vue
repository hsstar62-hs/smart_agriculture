<template>
  <main v-if="auth.isLoading.value" class="login-page" role="status">正在校验登录状态</main>
  <main v-else class="login-page">
    <InteractiveLoginBackground />
    <div class="login-shell">
      <header class="login-brand">
        <span aria-hidden="true" class="login-brand-mark">
          <Sunny />
        </span>
        <span class="login-brand-copy">
          <strong>运城番茄</strong>
          <small>智慧农业 · 运维入口</small>
        </span>
        <span class="login-brand-divider" />
        <span class="login-brand-descriptor">设施农业监测平台</span>
      </header>

      <div class="login-content">
        <section aria-label="项目与园区" class="login-context">
          <p class="login-context-kicker">
            <span class="login-context-dot" />
            运城番茄 · 设施温室
          </p>
          <p class="login-context-title">运维工作台</p>
          <p class="login-context-description">
            山西 · 运城
            <span aria-hidden="true">/</span>
            番茄种植区
          </p>
          <div aria-label="接入技术" class="login-protocols">
            <span>ZigBee</span>
            <span>STM32</span>
            <span>MQTT</span>
          </div>
        </section>

        <form class="login-panel" @submit.prevent="handleSubmit">
          <div class="login-panel-heading">
            <span aria-hidden="true" class="login-panel-icon">
              <Lock />
            </span>
            <span class="login-panel-caption">身份验证</span>
          </div>
          <h1>运维登录</h1>
          <p class="login-panel-description">登录以继续访问运维空间</p>

          <div class="login-fields">
            <div class="login-field">
              <label for="operator-email">邮箱</label>
              <div class="login-input-wrap">
                <Message aria-hidden="true" />
                <input
                  id="operator-email"
                  v-model="email"
                  autocomplete="username"
                  name="email"
                  placeholder="name@example.com…"
                  required
                  spellcheck="false"
                  type="email"
                />
              </div>
            </div>

            <div class="login-field">
              <label for="operator-password">密码</label>
              <div class="login-input-wrap">
                <Lock aria-hidden="true" />
                <input
                  id="operator-password"
                  v-model="password"
                  autocomplete="current-password"
                  name="password"
                  placeholder="输入登录密码…"
                  required
                  :type="showPassword ? 'text' : 'password'"
                />
                <button
                  :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                  :aria-pressed="showPassword"
                  class="login-password-toggle"
                  :title="showPassword ? '隐藏密码' : '显示密码'"
                  type="button"
                  @click="showPassword = !showPassword"
                >
                  <Hide v-if="showPassword" aria-hidden="true" />
                  <View v-else aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <p v-if="errorMessage" class="login-error" role="alert">
            {{ errorMessage }}
          </p>

          <button class="login-submit" :disabled="isSubmitting" type="submit">
            <span>{{ isSubmitting ? '正在登录' : '进入运维台' }}</span>
            <ArrowRight aria-hidden="true" />
          </button>

          <p class="login-panel-footer">仅限授权运维人员访问</p>
        </form>
      </div>

      <footer class="login-footer">
        <span>运城番茄智慧农业监测系统</span>
        <span> 运维值守 <i aria-hidden="true" /> </span>
      </footer>
    </div>
  </main>
</template>

<script setup lang="ts">
import { ArrowRight, Hide, Lock, Message, Sunny, View } from '@element-plus/icons-vue'
import { inject, ref } from 'vue'
import { useRouter } from 'vue-router'
import { authServiceKey } from './authServiceKey'
import InteractiveLoginBackground from './InteractiveLoginBackground.vue'
import type { AuthService } from './vueAuthService'
import '@/features/auth/login.css'

const injectedAuth = inject(authServiceKey)
if (!injectedAuth) throw new Error('登录页面未连接认证服务')
const auth: AuthService = injectedAuth

const router = useRouter()
const email = ref('')
const password = ref('')
const showPassword = ref(false)
const errorMessage = ref('')
const isSubmitting = ref(false)

async function handleSubmit() {
  errorMessage.value = ''
  isSubmitting.value = true

  try {
    await auth.signIn(email.value, password.value)
    await router.replace('/ops')
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '登录失败'
  } finally {
    isSubmitting.value = false
  }
}
</script>
