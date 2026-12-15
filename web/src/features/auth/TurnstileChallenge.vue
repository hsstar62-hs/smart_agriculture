<template>
  <section aria-label="Cloudflare 人机验证" class="turnstile-challenge">
    <div ref="container" class="turnstile-widget" />
    <p v-if="state === 'loading'" aria-live="polite" class="turnstile-message" role="status">
      正在加载人机验证
    </p>
    <p v-else-if="state === 'expired'" aria-live="polite" class="turnstile-message" role="status">
      验证已过期，正在重新验证。
    </p>
    <p v-else-if="errorMessage" class="turnstile-message turnstile-error" role="alert">
      {{ errorMessage }}
    </p>
    <button v-if="state === 'error' || stalled" type="button" class="retry-challenge" @click="reset">
      重新加载验证
    </button>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

interface TurnstileRenderOptions {
  sitekey: string
  callback: (token: string) => void
  'expired-callback': () => void
  'timeout-callback': () => void
  'refresh-expired': 'auto'
  'refresh-timeout': 'auto'
  'error-callback': (errorCode: string) => boolean
}

interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileRenderOptions): string
  reset(widgetId: string): void
  remove(widgetId: string): void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const container = ref<HTMLElement | null>(null)
const props = defineProps<{ siteKey?: string }>()
const state = ref<'loading' | 'ready' | 'verified' | 'expired' | 'error'>('loading')
const errorMessage = ref('')
const stalled = ref(false)
const scriptId = 'cloudflare-turnstile-api'
const timeoutMs = 15_000
let script: HTMLScriptElement | null = null
let widgetId: string | null = null
let timeoutId: number | undefined
let isMounted = false
let configuredSiteKey = ''

const emit = defineEmits<{
  verified: [token: string]
  expired: []
  error: []
}>()

function clearLoadTimeout() {
  if (timeoutId !== undefined) {
    window.clearTimeout(timeoutId)
    timeoutId = undefined
  }
}

function watchChallenge() {
  clearLoadTimeout()
  stalled.value = false
  timeoutId = window.setTimeout(() => { stalled.value = true }, timeoutMs)
}

function fail(message: string) {
  clearLoadTimeout()
  state.value = 'error'
  errorMessage.value = message
  emit('error')
}

function renderWidget() {
  if (!isMounted || !container.value) return
  const api = window.turnstile
  if (!api) {
    fail('无法加载人机验证，请检查网络后刷新页面重试。')
    return
  }

  clearLoadTimeout()
  try {
    state.value = 'ready'
    watchChallenge()
    widgetId = api.render(container.value, {
      sitekey: configuredSiteKey,
      'refresh-expired': 'auto',
      'refresh-timeout': 'auto',
      'timeout-callback': () => {
        state.value = 'ready'
        emit('expired')
        watchChallenge()
      },
      callback: (token) => {
        if (!token || !isMounted) return
        clearLoadTimeout()
        stalled.value = false
        errorMessage.value = ''
        state.value = 'verified'
        emit('verified', token)
      },
      'expired-callback': () => {
        state.value = 'expired'
        watchChallenge()
        emit('expired')
      },
      'error-callback': () => {
        fail('人机验证失败，请重新验证。')
        return true
      },
    })
  } catch {
    fail('无法加载人机验证，请刷新页面重试。')
  }
}

function handleScriptLoad() {
  renderWidget()
}

function handleScriptError() {
  fail('无法加载人机验证，请检查网络后刷新页面重试。')
}

function loadWidget() {
  configuredSiteKey = props.siteKey?.trim() ?? import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim() ?? ''
  if (!configuredSiteKey) {
    fail('尚未配置人机验证，请联系管理员完成配置。')
    return
  }
  if (window.turnstile) {
    renderWidget()
    return
  }

  script = document.getElementById(scriptId) as HTMLScriptElement | null
  if (!script) {
    script = document.createElement('script')
    script.id = scriptId
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.defer = true
  }

  script.addEventListener('load', handleScriptLoad)
  script.addEventListener('error', handleScriptError)
  timeoutId = window.setTimeout(() => fail('人机验证加载超时，请检查网络后刷新页面重试。'), timeoutMs)
  if (!script.isConnected) document.head.append(script)
}

function reset() {
  clearLoadTimeout()
  stalled.value = false
  errorMessage.value = ''
  emit('expired')
  if (widgetId && window.turnstile) {
    state.value = 'ready'
    watchChallenge()
    try {
      window.turnstile.reset(widgetId)
    } catch {
      fail('人机验证暂时无法重新加载。')
    }
    return
  }
  if (script && !window.turnstile) {
    script.removeEventListener('load', handleScriptLoad)
    script.removeEventListener('error', handleScriptError)
    script.remove()
    script = null
  }
  state.value = 'loading'
  loadWidget()
}

defineExpose({ reset })

onMounted(() => {
  isMounted = true
  loadWidget()
})

onBeforeUnmount(() => {
  isMounted = false
  clearLoadTimeout()
  script?.removeEventListener('load', handleScriptLoad)
  script?.removeEventListener('error', handleScriptError)
  if (widgetId) window.turnstile?.remove(widgetId)
})
</script>

<style scoped>
.turnstile-challenge {
  display: grid;
  min-height: 66px;
  justify-items: start;
  gap: 4px;
}

.turnstile-widget {
  width: 100%;
  min-height: 0;
}

.turnstile-message {
  margin: 0;
  color: #617263;
  font-size: 12px;
  line-height: 1.5;
}

.retry-challenge {
  font: inherit;
  color: inherit;
  background: transparent;
  padding: 6px 0;
  text-decoration: underline;
  cursor: pointer;
}
.turnstile-error {
  color: #9c4f3a;
}
</style>
