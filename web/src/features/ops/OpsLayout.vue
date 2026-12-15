<template>
  <div
    class="ops-shell"
    :class="{ 'ops-shell-overview': isOverview, 'is-sidebar-collapsed': sidebarCollapsed }"
    :data-font-size="appearance.fontSize.value"
    :data-ops-theme="appearance.theme.value"
    :style="{ '--ops-text-scale': appearance.fontSize.value / 14 }"
  >
    <a class="ops-skip-link" href="#ops-main-content">跳到主内容</a>
    <aside :class="['ops-sidebar', { 'is-open': mobileOpen }]">
      <RouterLink
        class="ops-brand"
        to="/ops"
        aria-label="番茄智农运维总览"
        @click="mobileOpen = false"
      >
        <span class="ops-brand-mark"><Crop class="ops-vue-icon" aria-hidden="true" /></span>
        <span><strong>番茄智农</strong><small>运维工作台</small></span>
      </RouterLink>
      <nav
        id="ops-navigation"
        aria-label="运维导航"
        :class="['ops-navigation', { 'is-open': mobileOpen }]"
      >
        <p class="ops-nav-caption">运行监控</p>
        <RouterLink
          v-for="item in visibleNavigation.filter(item=>primary.has(item.to))"
          :key="item.to"
          :aria-label="item.label"
          :title="sidebarCollapsed ? item.label : undefined"
          :class="['ops-nav-link', { 'is-active': isActive(item) }]"
          :to="item.to"
          :exact="item.exact"
          @pointerenter="warmRoute(item.to)"
          @focus="warmRoute(item.to)"
          @click="mobileOpen = false"
        >
          <component :is="item.icon" class="ops-vue-icon" aria-hidden="true" />
          <span>{{ item.label }}</span>
        </RouterLink>
        <p class="ops-nav-caption ops-nav-caption-secondary">接入与空间</p>
        <RouterLink
          v-for="item in secondaryNavigation"
          :key="item.to"
          :aria-label="item.label"
          :title="sidebarCollapsed ? item.label : undefined"
          :class="['ops-nav-link', { 'is-active': isActive(item) }]"
          :to="item.to"
          :exact="item.exact"
          @pointerenter="warmRoute(item.to)"
          @focus="warmRoute(item.to)"
          @click="mobileOpen = false"
        >
          <component :is="item.icon" class="ops-vue-icon" aria-hidden="true" />
          <span>{{ item.label }}</span>
        </RouterLink>
        <a
          class="ops-nav-link"
          href="/about.html"
          target="_blank"
          rel="noopener"
          aria-label="关于我们"
          title="关于我们（新标签页）"
          @click="mobileOpen = false"
        >
          <InfoFilled class="ops-vue-icon" aria-hidden="true" />
          <span>关于我们</span>
        </a>
      </nav>
      <div class="ops-sidebar-footer">
        <div class="ops-sidebar-site">
          <span class="ops-sidebar-dot" /><span
            >{{ selectedGreenhouse?.city ?? '运城' }} ·
            {{ selectedGreenhouse?.crop ?? '番茄温室' }}</span
          >
        </div>
        <div aria-label="当前登录账号" class="ops-sidebar-account">
          <span class="ops-sidebar-account-mark"
            ><User class="ops-vue-icon" aria-hidden="true"
          /></span>
          <span class="ops-sidebar-account-copy"
            ><small>{{ jobNames[job] }}</small
            ><strong>{{ auth.session.value?.user.email ?? '账号已登录' }}</strong></span
          >
        </div>
      </div>
    </aside>
    <button
      v-if="mobileOpen"
      aria-label="关闭导航遮罩"
      class="ops-mobile-backdrop"
      type="button"
      @click="mobileOpen = false"
    />

    <div class="ops-main">
      <div class="ops-sticky-head"><header class="ops-topbar" @keydown.esc="appearanceOpen = false">
        <button
          :aria-expanded="!sidebarCollapsed"
          :aria-label="sidebarCollapsed ? '展开导航栏' : '折叠导航栏'"
          class="ops-sidebar-toggle"
          type="button"
          @click="sidebarCollapsed = !sidebarCollapsed"
        >
          <Expand v-if="sidebarCollapsed" class="ops-vue-icon" aria-hidden="true" />
          <Fold v-else class="ops-vue-icon" aria-hidden="true" />
        </button>
        <button
          aria-controls="ops-navigation"
          :aria-expanded="mobileOpen"
          :aria-label="mobileOpen ? '关闭导航' : '打开导航'"
          class="ops-mobile-toggle"
          type="button"
          @click="mobileOpen = !mobileOpen"
        >
          <Menu v-if="!mobileOpen" class="ops-vue-icon" aria-hidden="true" />
          <Close v-else class="ops-vue-icon" aria-hidden="true" />
        </button>
        <div class="ops-topbar-title">
          <span class="ops-overline">运维工作区</span
          ><span class="ops-current-title">{{ currentTitle }}</span>
        </div>
        <label class="ops-greenhouse-select">
          <span>温室</span>
          <select
            aria-label="温室"
            :disabled="workspace.isLoading.value || workspace.greenhouses.value.length === 0"
            :value="workspace.greenhouseId.value"
            @change="selectGreenhouse"
          >
            <option v-if="workspace.greenhouses.value.length === 0" value="">暂无温室</option>
            <option
              v-for="greenhouse in workspace.greenhouses.value"
              :key="greenhouse.id"
              :value="greenhouse.id"
            >
              {{ greenhouse.name }}
            </option>
          </select>
        </label>
        <div
v-if="canMqtt"
          class="ops-connection"
          :class="`is-${connectionDetails.tone}`"
          :data-state="isGreenhouseSpace ? 'simulated' : connectionState"
          :title="
            isGreenhouseSpace
              ? '此工作区只使用模拟遥测与设备状态'
              : (mqtt.error.value?.message ?? '本地 MQTT 桥接状态')
          "
          aria-live="polite"
        >
          <component
            :is="isGreenhouseSpace ? Crop : Connection"
            class="ops-vue-icon"
            aria-hidden="true"
          />
          <span>{{ connectionDetails.label }}</span>
        </div>
        <button
          aria-controls="ops-appearance-dialog"
          :aria-expanded="appearanceOpen"
          aria-haspopup="dialog"
          aria-label="外观设置"
          class="ops-appearance-trigger"
          type="button"
          @click="appearanceOpen = !appearanceOpen"
        >
          <Setting class="ops-vue-icon" aria-hidden="true" />
        </button>
        <button class="ops-logout" type="button" @click="signOut">
          <SwitchButton class="ops-vue-icon" aria-hidden="true" /><span>退出登录</span>
        </button>
        <p v-if="signOutError" class="ops-signout-error" role="alert">
          {{ signOutError }}
        </p>

        <section
          v-if="appearanceOpen"
          id="ops-appearance-dialog"
          aria-labelledby="ops-appearance-title"
          class="ops-appearance-popover"
          role="dialog"
        >
          <header class="ops-appearance-heading">
            <div>
              <span>番茄温室 · 运维工作台</span>
              <h2 id="ops-appearance-title">外观与可读性</h2>
            </div>
            <button
              aria-label="关闭外观设置"
              class="ops-appearance-close"
              type="button"
              @click="appearanceOpen = false"
            >
              <Close class="ops-vue-icon" aria-hidden="true" />
            </button>
          </header>
          <fieldset class="ops-appearance-palettes">
            <legend>主题配色</legend>
            <div
              ref="themeSwitchTrack"
              :aria-label="`当前主题：${selectedTheme.name}。拖动切换主题`"
              :class="['ops-theme-switch-track', { 'is-animating': themeSwitchAnimating }]"
              :data-selected-theme="appearance.theme.value"
              :style="themeSwitchStyle"
              aria-hidden="true"
              @pointercancel="endThemeScrub"
              @pointerdown="startThemeScrub"
              @pointermove="scrubTheme"
              @pointerup="endThemeScrub"
            >
              <span class="ops-theme-switch-rail" />
              <span class="ops-theme-switch-stop is-first" />
              <span class="ops-theme-switch-stop is-middle" />
              <span class="ops-theme-switch-stop is-last" />
              <span class="ops-theme-switch-indicator">
                <span
                  :class="[
                    'ops-theme-pixel-icon',
                    `is-${appearance.theme.value}`,
                    { 'is-bursting': themeSwitchAnimating },
                  ]"
                  ><i v-for="pixel in 9" :key="pixel"
                /></span>
              </span>
            </div>
            <div class="ops-appearance-palette-grid">
              <button
                v-for="theme in opsAppearanceThemes"
                :key="theme.id"
                :aria-label="`选择主题配色 ${theme.name}`"
                :aria-pressed="appearance.theme.value === theme.id"
                :class="[
                  'ops-appearance-palette',
                  { 'is-selected': appearance.theme.value === theme.id },
                ]"
                :tabindex="appearance.theme.value === theme.id ? 0 : -1"
                type="button"
                @click="selectTheme(theme.id)"
                @keydown="handleThemeKeydown($event, opsAppearanceThemes.indexOf(theme))"
              >
                <strong>{{ theme.name }}</strong><small>{{ theme.description }}</small>
              </button>
            </div>
          </fieldset>
          <div class="ops-appearance-font">
            <label for="ops-font-size"
              ><span><strong>工作台字号</strong><small>调节指标、设备表格与辅助信息</small></span
              ><output for="ops-font-size" aria-live="polite"
                >{{ appearance.fontSize.value }} px</output
              ></label
            >
            <input
              id="ops-font-size"
              aria-label="工作台字号"
              type="range"
              min="12"
              max="18"
              step="1"
              :value="appearance.fontSize.value"
              @input="setFontSize"
            />
            <div class="ops-appearance-scale-labels" aria-hidden="true">
              <span>紧凑</span><span>标准</span><span>大字</span>
            </div>
          </div>
          <p class="ops-appearance-note">外观仅保存在此浏览器，不会改动温室数据或设备状态。</p>
        </section>
      </header>

      <aside v-if="critical || (drill && drill.stage>=2 && drill.stage<=4)" class="strong-warning" role="alert" aria-label="强预警">
        <RouterLink v-if="critical" to="/ops/alarms">
          <Warning class="ops-vue-icon" /> 严重告警　{{ critical.source==='simulated'?'模拟数据':'规则告警' }}　{{ selectedGreenhouse?.name }}　{{ critical.title }}　{{ critical.actual_value }}　查看告警
        </RouterLink>
        <RouterLink v-if="drill && drill.stage>=2 && drill.stage<=4" to="/ops/drills" :class="{amber:drill.stage!==3}">
          <Warning class="ops-vue-icon" /> 演练　{{ steps[drill.stage] }}　{{ selectedGreenhouse?.name }}　{{ scenarios[drill.scenario].title }}　{{ valueAt(drill.scenario,drill.stage) }}　查看演练
        </RouterLink>
      </aside>
      </div>
      <main id="ops-main-content" class="ops-content" tabindex="-1">
        <h1 v-if="!isOverview && !isDevices" class="ops-page-title">
          {{ currentTitle }}
        </h1>
        <div aria-label="模拟环境说明" class="ops-simulation-notice" role="note">
          <span class="ops-simulation-dot" aria-hidden="true" /><strong>模拟环境</strong>
          <span
            >设备状态、遥测与告警均为模拟数据。MQTT
            状态仅反映本地桥接服务，不代表实体网关在线。</span
          >
        </div>
        <section v-if="!isOverview" aria-label="场站信息" class="ops-site-strip">
          <div class="ops-site-identity">
            <span class="ops-site-mark"><Crop class="ops-vue-icon" aria-hidden="true" /></span>
            <div>
              <span class="ops-site-overline">当前场站</span
              ><strong>{{
                selectedGreenhouse?.name ??
                (workspace.isLoading.value ? '温室信息加载中' : '温室信息待加载')
              }}</strong>
            </div>
          </div>
          <div class="ops-site-facts">
            <span
              ><Location class="ops-vue-icon" aria-hidden="true" />{{
                selectedGreenhouse
                  ? `${selectedGreenhouse.province}${selectedGreenhouse.city}`
                  : '地点待加载'
              }}</span
            >
            <span
              ><Sunny class="ops-vue-icon" aria-hidden="true" />{{
                selectedGreenhouse?.crop ?? '作物待加载'
              }}</span
            >
            <span
              ><span class="ops-fact-hash" aria-hidden="true">#</span
              ><code>{{ selectedGreenhouse?.code ?? '—' }}</code></span
            >
          </div>
        </section>
        <RouterView v-slot="{ Component }">
          <Transition name="ops-route" :duration="{ enter: 140, leave: 0 }">
            <component :is="Component" :key="job" />
          </Transition>
        </RouterView>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, provide, ref, watch } from 'vue'
import { loadRouteLocation, useRoute, useRouter } from 'vue-router'
import {
  Close,
  Connection,
  Cpu,
  Crop,
  Expand,
  Fold,
  InfoFilled,
  Location,
  Menu,
  Odometer,
  Setting,
  Sunny,
  SwitchButton,
  User,
  Warning,
} from '@element-plus/icons-vue'
import { invalidateDashboardCache } from '../dashboard/api'
import { authServiceKey } from '../auth/authServiceKey'
import { getMqttDisplayState, mqttDisplayStateDetails } from '@/features/ops/mqttHealth'
import { opsAppearanceThemes } from '@/features/ops/opsAppearance'
import { useOpsWorkspaceVue } from './useOpsWorkspaceVue'
import { useMqttHealthVue } from './useMqttHealthVue'
import { useOpsAppearanceVue } from './useOpsAppearanceVue'
import { opsMqttKey, opsWorkspaceKey } from './opsVueKeys'
import '@/features/ops/ops.css'
import './ops-vue.css'
import './duties.css'
import {useJob,jobNames,visible} from './jobs'
import {useDrills,drillsKey,steps,scenarios,valueAt} from './drills'
import {DataLine,Notebook,Management,Bell} from '@element-plus/icons-vue'

const auth = injectRequiredAuth()
const route = useRoute()
const router = useRouter()
watch(auth.session, (session) => {
  invalidateDashboardCache()
  if (!session) {
    void router.replace('/ops/login')
    return
  }
  void auth.refreshOperatorAdminAccess()
}, { immediate: true })
const workspace = useOpsWorkspaceVue()
const job=useJob()
watch(job,()=>{
  invalidateDashboardCache()
  workspace.retry()
},{flush:'sync'})
const drills=useDrills(workspace.greenhouseId,job)
provide(drillsKey,drills)
const {critical,current:drill}=drills
const canMqtt=computed(()=>visible(job.value,'/ops/integrations/mqtt'))
const mqttPollingEnabled = computed(() => canMqtt.value && route.path !== '/ops/greenhouse')
const mqtt = useMqttHealthVue(mqttPollingEnabled)
const appearance = useOpsAppearanceVue()
provide(opsWorkspaceKey, workspace)
provide(opsMqttKey, mqtt)

type NavigationItem = { to: string; label: string; icon: typeof Odometer; exact?: boolean }

const navigation: NavigationItem[] = [
  { to: '/ops', label: '总览', icon: Odometer, exact: true },
  { to: '/ops/devices', label: '设备管理', icon: Cpu },
  { to: '/ops/alarms', label: '告警', icon: Warning },
  { to:'/ops/drills', label:'预警模拟',icon:Bell },
  { to:'/ops/history',label:'历史数据',icon:DataLine },
  { to:'/ops/jobs',label:'岗位管理',icon:Management },
  { to:'/ops/audit',label:'操作日志',icon:Notebook },
  { to: '/ops/integrations/mqtt', label: 'MQTT 接入', icon: Connection },
  { to: '/ops/greenhouse', label: '温室空间', icon: Crop },
]
const accountReviewNavigation: NavigationItem = {
  to: '/ops/account-review',
  label: '账号审核',
  icon: User,
}
const visibleNavigation = computed(() => [
  ...navigation.filter(item=>visible(job.value,item.to)),
  ...(job.value==='admin' && auth.operatorAdminStatus.value === 'allowed' ? [accountReviewNavigation] : []),
])
const primary=new Set(['/ops','/ops/devices','/ops/alarms','/ops/history','/ops/drills'])
const secondaryNavigation = computed(() => visibleNavigation.value.filter(item=>!primary.has(item.to)))
const mobileOpen = ref(false)
const sidebarCollapsed = ref(false)
const appearanceOpen = ref(false)
const themeSwitchTrack = ref<HTMLElement | null>(null)
const themeSwitchAnimating = ref(false)
const signOutError = ref('')
const isOverview = computed(() => route.path === '/ops')
const isDevices = computed(() => route.path === '/ops/devices')
const isGreenhouseSpace = computed(() => route.path === '/ops/greenhouse')
const selectedGreenhouse = computed(() =>
  workspace.greenhouses.value.find(({ id }) => id === workspace.greenhouseId.value),
)
const connectionState = computed(() => getMqttDisplayState(mqtt.health.value))
const connectionDetails = computed(() =>
  isGreenhouseSpace.value
    ? { label: '模拟模式', tone: 'simulated' }
    : mqttDisplayStateDetails[connectionState.value],
)
const currentTitle = computed(
  () =>
    visibleNavigation.value.find((item) =>
      item.exact ? route.path === item.to : route.path.startsWith(item.to),
    )?.label ?? '运维工作台',
)
const selectedTheme = computed(
  () => opsAppearanceThemes.find(({ id }) => id === appearance.theme.value) ?? opsAppearanceThemes[0],
)
const themeSwitchStyle = computed(() => ({
  '--ops-theme-position': ['14%', '50%', '86%'][Math.max(0, themeIndex.value)] ?? '14%',
}))
const themeIndex = computed(() =>
  Math.max(0, opsAppearanceThemes.findIndex(({ id }) => id === appearance.theme.value)),
)
let themeSwitchTimer: ReturnType<typeof window.setTimeout> | undefined
let isThemeScrubbing = false
onBeforeUnmount(() => {
  if (themeSwitchTimer !== undefined) window.clearTimeout(themeSwitchTimer)
})

// Fetch route code on intent. Navigation still runs the normal access guards.
function warmRoute(path: string) {
  if (path === route.path || path === '/ops/account-review') return
  const network = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (!network?.saveData) void loadRouteLocation(router.resolve(path)).catch(() => undefined)
}

function isActive(item: NavigationItem) {
  return item.exact ? route.path === item.to : route.path.startsWith(item.to)
}

function selectGreenhouse(event: Event) {
  workspace.setGreenhouseId((event.target as HTMLSelectElement).value)
}

function setFontSize(event: Event) {
  appearance.setFontSize(Number((event.target as HTMLInputElement).value))
}

function selectTheme(themeId: (typeof opsAppearanceThemes)[number]['id']) {
  if (appearance.theme.value === themeId) return
  appearance.setTheme(themeId)
  themeSwitchAnimating.value = false
  if (themeSwitchTimer !== undefined) window.clearTimeout(themeSwitchTimer)
  window.requestAnimationFrame(() => {
    themeSwitchAnimating.value = true
    themeSwitchTimer = window.setTimeout(() => {
      themeSwitchAnimating.value = false
      themeSwitchTimer = undefined
    }, 520)
  })
}

function selectThemeAtPointer(event: PointerEvent) {
  const track = themeSwitchTrack.value
  if (!track) return
  const bounds = track.getBoundingClientRect()
  if (bounds.width <= 0) return
  const progress = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width))
  const index = Math.min(opsAppearanceThemes.length - 1, Math.round(progress * (opsAppearanceThemes.length - 1)))
  const theme = opsAppearanceThemes[index]
  if (theme) selectTheme(theme.id)
}

function startThemeScrub(event: PointerEvent) {
  if (event.button !== 0) return
  isThemeScrubbing = true
  themeSwitchTrack.value?.setPointerCapture(event.pointerId)
  selectThemeAtPointer(event)
}

function scrubTheme(event: PointerEvent) {
  if (isThemeScrubbing) selectThemeAtPointer(event)
}

function endThemeScrub() {
  isThemeScrubbing = false
}

function handleThemeKeydown(event: KeyboardEvent, currentIndex: number) {
  let nextIndex = currentIndex
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    nextIndex = Math.min(opsAppearanceThemes.length - 1, currentIndex + 1)
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    nextIndex = Math.max(0, currentIndex - 1)
  } else if (event.key === 'Home') {
    nextIndex = 0
  } else if (event.key === 'End') {
    nextIndex = opsAppearanceThemes.length - 1
  } else {
    return
  }
  event.preventDefault()
  const theme = opsAppearanceThemes[nextIndex]
  if (theme) selectTheme(theme.id)
  const buttons = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLButtonElement>(
    '.ops-appearance-palette',
  )
  buttons?.[nextIndex]?.focus()
}

async function signOut() {
  signOutError.value = ''
  try {
    await auth.signOut()
  } catch (error) {
    signOutError.value = error instanceof Error ? error.message : '退出登录失败'
  }
}

function injectRequiredAuth() {
  const service = inject(authServiceKey)
  if (!service) throw new Error('OpsLayout must be used with the auth service')
  return service
}
</script>
