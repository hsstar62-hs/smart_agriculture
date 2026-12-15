<template>
  <main v-if="auth.isLoading.value" class="login-page" role="status">正在校验登录状态</main>
  <main v-else class="login-page login-shoal-page" :data-login-theme="appearance.theme.value">
    <LoginShoalBackground :theme="appearance.theme.value" :enabled="backgroundMotion" />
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
        <div class="login-display-controls">
          <button class="login-scene-control" type="button" :aria-label="isNight ? '切换为白天主题' : '切换为夜间主题'" @click="toggleTheme">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path v-if="!isNight" d="M20 14a8 8 0 0 1-10-10 8 8 0 1 0 10 10Z" /><g v-else><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></g></svg>
            <span>{{ isNight ? '白天' : '夜间' }}</span>
          </button>
          <button class="login-scene-control" type="button" :aria-label="backgroundMotion ? '暂停背景动效' : '继续背景动效'" :aria-pressed="!backgroundMotion" @click="backgroundMotion = !backgroundMotion">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path v-if="backgroundMotion" d="M9 5v14M15 5v14" /><path v-else d="m8 5 11 7-11 7Z" /></svg>
            <span>{{ backgroundMotion ? '暂停' : '继续' }}</span>
          </button>
        </div>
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

        <section aria-labelledby="login-title" class="login-panel">
          <div class="login-panel-heading">
            <span aria-hidden="true" class="login-panel-icon">
              <Lock />
            </span>
            <span class="login-panel-caption">身份验证</span>
          </div>

          <div v-if="mode !== 'otp'" aria-label="认证方式" class="login-mode-tabs" role="group">
            <button
              aria-label="登录"
              :aria-pressed="mode === 'login'"
              class="login-mode-tab"
              type="button"
              @click="switchMode('login')"
            >
              登录
            </button>
            <button
              aria-label="申请运维账号"
              :aria-pressed="mode === 'signup'"
              class="login-mode-tab"
              type="button"
              @click="switchMode('signup')"
            >
              申请运维账号
            </button>
          </div>

          <h1 id="login-title">{{ title }}</h1>
          <p class="login-panel-description">{{ description }}</p>

          <form v-if="mode !== 'otp'" class="login-form" @submit.prevent="handleSubmit">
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
                    :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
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

              <div v-if="mode === 'signup'" class="login-field">
                <label for="operator-password-confirmation">确认密码</label>
                <div class="login-input-wrap">
                  <Lock aria-hidden="true" />
                  <input
                    id="operator-password-confirmation"
                    v-model="passwordConfirmation"
                    autocomplete="new-password"
                    name="password-confirmation"
                    placeholder="再次输入密码…"
                    required
                    :type="showPassword ? 'text' : 'password'"
                  />
                </div>
              </div>
              <template v-if="mode==='signup'">
                <div class="login-field">
                  <label for="full-name">真实姓名</label>
                  <div class="login-input-wrap"><input id="full-name" v-model.trim="fullName" autocomplete="name" maxlength="50" required /></div>
                </div>
                <div class="login-field">
                  <label for="job">申请岗位</label>
                  <div class="login-input-wrap"><select id="job" v-model="requested" required style="width:100%;color:inherit;background:transparent;border:0;font:inherit;padding:10px">
                    <option disabled value="">请选择岗位</option>
                    <option v-for="j in applicants" :key="j" :value="j">{{ jobNames[j] }}</option>
                  </select></div>
                </div>
                <div class="login-field"><label for="site">所属温室</label>
                  <div class="login-input-wrap"><input id="site" readonly value="运城番茄示范温室" /></div>
                </div>
                <div class="login-field"><label for="job-note">申请说明（可选）</label>
                  <div class="login-input-wrap"><input id="job-note" v-model.trim="note" maxlength="200" placeholder="日常职责或申请原因" /></div>
                </div>
              </template>
            </div>

            <p v-if="renewStatus" role="status">{{ renewStatus }}</p>
            <TurnstileChallenge
              ref="turnstile"
              @error="captchaToken = ''; renewStatus = ''"
              @expired="captchaToken = ''"
              @verified="handleCaptchaVerified"
            />

            <p v-if="errorMessage" class="login-error" role="alert">
              {{ errorMessage }}
            </p>
            <p v-if="noticeMessage" class="login-success" role="status">
              {{ noticeMessage }}
            </p>

            <button class="login-submit" :disabled="isSubmitting || !captchaToken" type="submit">
              <span>{{ isSubmitting ? (mode === 'login' ? '正在进入工作台…' : '正在发送…') : submitLabel }}</span>
              <ArrowRight aria-hidden="true" />
            </button>
          </form>

          <form v-else class="login-form" @submit.prevent="handleSubmit">
            <div class="login-field">
              <label for="signup-code">邮箱验证码</label>
              <div class="login-input-wrap login-code-input-wrap">
                <Message aria-hidden="true" />
                <input
                  id="signup-code"
                  v-model="signupCode"
                  autocomplete="one-time-code"
                  inputmode="numeric"
                  maxlength="8"
                  name="signup-code"
                  placeholder="输入 8 位验证码"
                  required
                  spellcheck="false"
                  type="text"
                  @input="sanitizeSignupCode"
                />
              </div>
              <span class="login-field-hint">验证码已发送至 {{ email }}</span>
            </div>

            <p v-if="renewStatus" role="status">{{ renewStatus }}</p>
            <TurnstileChallenge
              ref="turnstile"
              @error="captchaToken = ''; renewStatus = ''"
              @expired="captchaToken = ''"
              @verified="handleCaptchaVerified"
            />

            <p v-if="errorMessage" class="login-error" role="alert">
              {{ errorMessage }}
            </p>
            <p v-if="noticeMessage" class="login-success" role="status">
              {{ noticeMessage }}
            </p>

            <div class="login-code-actions">
              <button class="login-submit" :disabled="isSubmitting" type="submit">
                <span>{{ isSubmitting ? '正在验证' : '验证邮箱' }}</span>
                <ArrowRight aria-hidden="true" />
              </button>
              <button
                aria-label="重新发送验证码"
                class="login-secondary-action"
                :disabled="isSubmitting || !captchaToken"
                type="button"
                @click="handleResend"
              >
                重新发送验证码
              </button>
            </div>
            <button class="login-back-action" type="button" @click="switchMode('login')">
              返回登录
            </button>
          </form>

          <p class="login-panel-footer">
            {{ mode === 'otp' ? '邮箱验证后还需管理员授权，账号才可进入运维台' : '仅限授权运维人员访问' }}
          </p>
        </section>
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
import { computed, inject, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { authServiceKey } from './authServiceKey'
import LoginShoalBackground from './LoginShoalBackground.vue'
import { useOpsAppearanceVue } from '../ops/useOpsAppearanceVue'
import { readOpsSceneMotion, writeOpsSceneMotion } from '../ops/opsAppearance'
import TurnstileChallenge from './TurnstileChallenge.vue'
import type { AuthService } from './vueAuthService'
import '@/features/auth/login.css'
import './login-shoal.css'

const injectedAuth = inject(authServiceKey)
if (!injectedAuth) throw new Error('登录页面未连接认证服务')
const auth: AuthService = injectedAuth
const appearance = useOpsAppearanceVue()
const backgroundMotion = ref(readOpsSceneMotion())
const isNight = computed(() => appearance.theme.value === 'night-shift')
watch(backgroundMotion, writeOpsSceneMotion)
function toggleTheme() { appearance.setTheme(isNight.value ? 'daylight' : 'night-shift') }

const router = useRouter()
const mode = ref<'login' | 'signup' | 'otp'>('login')
const email = ref('')
const password = ref('')
const passwordConfirmation = ref('')
import { applicants, jobNames } from '../ops/jobs'
const fullName = ref('')
const requested = ref('')
const note = ref('')
const signupCode = ref('')
const captchaToken = ref('')
const showPassword = ref(false)
const errorMessage = ref('')
const noticeMessage = ref('')
const isSubmitting = ref(false)
const turnstile = ref<{ reset(): void } | null>(null)

const title = computed(() =>
  mode.value === 'login' ? '运维登录' : mode.value === 'signup' ? '申请运维账号' : '验证邮箱',
)
const description = computed(() =>
  mode.value === 'login'
    ? '登录以继续访问运维空间'
    : mode.value === 'signup'
      ? '验证邮箱后提交申请，运维权限由管理员人工授权'
      : '输入邮件中的 8 位验证码，完成邮箱验证',
)
const submitLabel = computed(() =>
  mode.value === 'login'
    ? '进入运维台'
    : mode.value === 'signup'
      ? '发送邮箱验证码'
      : '验证邮箱',
)

function switchMode(nextMode: 'login' | 'signup') {
  if (isSubmitting.value || mode.value === nextMode) return
  renewStatus.value = ''
  mode.value = nextMode
  errorMessage.value = ''
  noticeMessage.value = ''
  captchaToken.value = ''
  turnstile.value?.reset()
}

let verifiedAt = 0
const renewStatus = ref('')
function renewChallenge() {
  captchaToken.value = ''
  renewStatus.value = '正在重新验证，完成后请再提交一次。'
  turnstile.value?.reset()
}
function authFailure(error: unknown, fallback: string) {
  const message = getFriendlyAuthError(error, fallback)
  if (message.includes('人机验证') || (error as {code?: string} | null)?.code === 'captcha_failed') {
    renewChallenge()
  } else {
    errorMessage.value = message
    captchaToken.value = ''
    turnstile.value?.reset()
  }
}
function consumeCaptcha(): string | null {
  const token = captchaToken.value
  if (!token) {
    errorMessage.value = '请先完成人机验证，再继续操作。'
    return null
  }
  if (Date.now() - verifiedAt >= 270_000) {
    renewChallenge()
    return null
  }
  captchaToken.value = ''
  return token
}

function handleCaptchaVerified(token: string) {
  if (isSubmitting.value || !token) return
  verifiedAt = Date.now()
  captchaToken.value = token
  renewStatus.value = ''
  if (errorMessage.value.includes('人机验证')) errorMessage.value = ''
}

function sanitizeSignupCode(event: Event) {
  const input = event.target as HTMLInputElement
  signupCode.value = input.value.replace(/\D/g, '').slice(0, 8)
}

function getFriendlyAuthError(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback
  if (/[\u3400-\u9fff]/.test(error.message)) return error.message

  const message = error.message.toLowerCase()
  if (message.includes('captcha') || message.includes('turnstile')) {
    return '人机验证未通过或已过期，请重新完成验证。'
  }
  if (message.includes('invalid login credentials') || message.includes('invalid email or password')) {
    return '邮箱或密码不正确，请检查后重试。'
  }
  if (message.includes('already registered') || message.includes('user already exists')) {
    return '该邮箱已注册，请返回登录或重新申请验证码。'
  }
  if (
    (message.includes('token') && (message.includes('expired') || message.includes('invalid'))) ||
    message.includes('invalid token')
  ) {
    return '验证码无效或已过期，请检查后重新输入。'
  }
  if (message.includes('rate limit') || message.includes('too many requests')) {
    return '操作过于频繁，请稍后再试。'
  }
  if (message.includes('fetch') || message.includes('network') || message.includes('timeout')) {
    return '网络连接失败，请检查网络后重试。'
  }
  return fallback
}

async function handleSubmit() {
  if (isSubmitting.value) return
  errorMessage.value = ''
  noticeMessage.value = ''

  if (mode.value === 'otp') {
    if (!/^\d{8}$/.test(signupCode.value)) {
      errorMessage.value = '请输入完整的 8 位邮箱验证码。'
      return
    }
    isSubmitting.value = true
    try {
      await auth.verifySignupCode(email.value.trim(), signupCode.value)
      await router.replace('/ops')
    } catch (error) {
      errorMessage.value = getFriendlyAuthError(error, '验证码验证失败，请检查后重试。')
    } finally {
      isSubmitting.value = false
    }
    return
  }

  if (mode.value === 'signup' && password.value !== passwordConfirmation.value) {
    errorMessage.value = '两次输入的密码不一致，请重新确认。'
    return
  }

  if(mode.value==='signup' && (!fullName.value || !requested.value)){
    errorMessage.value='请填写真实姓名并选择岗位'
    return
  }
  const token = consumeCaptcha()
  if (!token) return
  isSubmitting.value = true

  try {
    if (mode.value === 'login') {
      await auth.signIn(email.value.trim(), password.value, token)
      await router.replace('/ops')
    } else {
      await auth.signUp(email.value.trim(), password.value, token, {
        full_name:fullName.value, requested_job:requested.value, requested_site:'YC-TOMATO-01', application_note:note.value,
      })
      mode.value = 'otp'
      password.value = ''
      passwordConfirmation.value = ''
      signupCode.value = ''
      noticeMessage.value = '验证码已发送至 ' + email.value.trim()
    }
  } catch (error) {
    authFailure(error, '操作失败，请稍后重试。')
  } finally {
    isSubmitting.value = false
  }
}

async function handleResend() {
  if (isSubmitting.value) return
  errorMessage.value = ''
  noticeMessage.value = ''
  const token = consumeCaptcha()
  if (!token) return
  isSubmitting.value = true
  try {
    await auth.resendSignupCode(email.value.trim(), token)
    noticeMessage.value = '验证码已重新发送，请查看邮箱。'
    turnstile.value?.reset()
  } catch (error) {
    authFailure(error, '验证码发送失败，请稍后重试。')
  } finally {
    isSubmitting.value = false
  }
}

</script>
