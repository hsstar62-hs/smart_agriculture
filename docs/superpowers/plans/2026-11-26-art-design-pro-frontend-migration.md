# 智慧农业 Web 前端全站迁移实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement this plan task-by-task. Each task is a reviewable checkpoint. Use checkbox (`- [ ]`) syntax to track progress.

**Goal:** 将 `web/` 中所有 React 路由迁移为 Vue 3、TypeScript、Vite、Element Plus、Tailwind CSS 前端，保持现有业务行为和服务契约，并完成正式运维台视觉更新。

**Architecture:** 迁移期间保留 React 主入口作为工作区基线，使用独立的 Vue 入口、Vite 配置和开发端口逐个迁移路由；纯 TypeScript API、selectors、模拟逻辑和 Three.js 场景工厂优先复用。所有 Vue 路由和 E2E 验收通过后，再切换正式入口并删除 React 运行时，生产版本只包含 Vue。

**Tech Stack:** Vue 3 Composition API、TypeScript、Vite、Vue Router、Element Plus、Tailwind CSS v4、ECharts、Supabase JS、Three.js、Vitest、Vue Test Utils、Playwright；代码检查采用 ESLint、Prettier、Stylelint。

**Spec:** `docs/superpowers/specs/2026-11-26-art-design-pro-frontend-migration-design.md`

## Global Constraints

- 全部现有 URL 原样保留：`/demo`、`/ops/login`、`/ui-preview`、`/ops`、`/ops/greenhouse`、`/ops/devices`、`/ops/alarms`、`/ops/integrations/mqtt`。
- 单账号 Supabase 登录、退出、登录态恢复、受保护路由重定向及当前认证语义不变。
- 现有 Supabase schema、RLS、查询/写入、模拟遥测、模拟告警、数据清理规则和 MQTT 接口均不变。
- 模拟设备与模拟数据在所有相关页面继续明确标注“模拟”，不显示成真实硬件在线。
- `/demo`、`/ops/login`、`/ui-preview` 只迁移技术实现，保留现有产品定位和页面视觉，不套用正式 Ops 新 shell。
- 温室尺寸、点位、设备/空间数据、主题及字号的现有持久化行为不回退。
- 维持 URL、主要可访问名称、表单校验、筛选、告警闭环和桌面/手机行为。
- Vue 3D 场景卸载时释放 renderer、controls、几何体/材质、ResizeObserver、事件监听与动画帧。
- 运维台三主题保持：田野青绿、日光暖白、夜间墨绿；主题 token 基准色：`#F3F6F1`、`#FFFFFF`、`#183B2B`、`#39845A`、`#D95D4F`、`#C68A2B`。
- 字体层级：页面标题 26 px、分区标题 18 px、关键读数 30–36 px、正文/控件 14–16 px、辅助标签 12–13 px；字号滑条保持 12–18 px。
- 不更改 Supabase migrations/SQL、MQTT 服务、登录认证规则或真实设备链路。
- 现有工作区有大量未提交及未跟踪成果。禁止 `git reset`、`git clean`、全量 stash、`git add -A`；迁移过程中逐项保留，不覆盖无关文件。

## Review Focus

- 初始 `getSession()` 延迟返回但中间已发生 auth event 时，旧结果不能覆盖新 Session；由 Task 3 的 auth service 单测锁定。
- 刷新所有 Ops 深层路由时，未登录必须显示认证校验态后跳转 `/ops/login`，不能短暂闪现受保护内容；由 Task 3 的 router 测试和 Task 10 的 Playwright 用例锁定。
- Greenhouse 3D 页面反复挂载/卸载时不得残留 RAF、renderer 或 ResizeObserver；由 Task 9 的场景组件测试锁定。
- 模拟遥测只能在 loopback Supabase 显式上传且替换原模拟批次，不得自动上传云端或接收非模拟读数；由 Task 9 复用模拟 API 测试并由现有 greenhouse E2E 锁定。
- 主题与字号偏好只作用于 Ops，且刷新后仍保持；由 Task 6 的 appearance 测试及 Task 10 的 Playwright 用例锁定。

---

## 文件与边界映射

迁移中的 Vue app 根与独立 HTML 暂放在 `web/vue-migration/`，Vue 功能组件与正式功能目录并列放置为 `.vue` 文件；对应 React `.tsx` 文件在切换前保留。临时 Vite root 使用 `web/vue-migration/`，这样所有原始 `/ops/...` path 和 deep-link refresh 都由迁移版 HTML 接管，不会误载 React 的 `web/index.html`。

| 责任 | Vue 目标文件 | 现有可复用逻辑 |
|---|---|---|
| 临时入口/应用/路由 | `web/vue-migration/index.html`、`web/vue-migration/src/main.ts`、`web/vue-migration/src/App.vue`、`web/vue-migration/src/app/router.ts` | 现有路由清单和路径语义 |
| 身份认证 | `web/vue-migration/src/features/auth/vueAuthService.ts`、`authServiceKey.ts`、`LoginPage.vue` → 最终合入 `web/src/features/auth/` | `lib/supabase/client.ts`、Supabase auth contract |
| Dashboard 公共组件 | `web/vue-migration/src/components/*.vue`、`web/vue-migration/src/features/dashboard/*.vue` → 最终合入原目录 | `dashboard/api.ts`、`selectors.ts`、`types.ts` |
| Ops shell/状态 | `web/vue-migration/src/features/ops/OpsLayout.vue`、Vue composables → 最终合入原目录 | `opsAppearance.ts`、`mqttHealth.ts`、`deviceSelectors.ts`、`alarmSelectors.ts` |
| 设备/告警/MQTT | `web/vue-migration/src/features/ops/{Devices,Alarms,MqttIntegration}Page.vue` → 最终合入原目录 | 现有 API、selectors、状态语义 |
| 温室工作台与场景 | `web/vue-migration/src/features/ops/GreenhouseSpacePage.vue`、`web/vue-migration/src/features/greenhouse/GreenhouseScene.vue` → 最终合入原目录 | greenhouse API、layout、simulation、sceneFactory |
| 设计预览 | `web/vue-migration/src/features/preview/{UiPreviewPage,PreviewWorkbench}.vue` → 最终合入原目录 | `previewData.ts`、`GreenhousePreviewModel.ts` |
| 最终入口/构建 | `web/index.html`、`web/vite.config.ts`、`web/tsconfig*.json`、`web/package.json` | 当前 MQTT proxy、Three.js 分包及环境变量 |

## Task 1: 建立迁移前基线与工作区保护清单

**Files:**
- Create: `docs/superpowers/plans/2026-11-26-art-design-pro-frontend-migration-baseline.md`
- Read only: `web/src/app/router.tsx`、`web/e2e/dashboard.spec.ts`、`web/e2e/greenhouse-space.spec.ts`、当前 Git 状态

**Interfaces:**
- Produces: 已有路由/测试/数据契约基线；后续任务不得变更其中 Supabase、MQTT、模拟数据边界。

- [ ] **Step 1: 记录现存路由与页面断言**

在 baseline 文档列出全部 8 个路由、匿名访问 `/ops` 的登录跳转、各 E2E 关键流程、环境变量名称和启动端口。

- [ ] **Step 2: 运行迁移前验证并记录原始结果**

Run: `npm --prefix web test`

Run: `npm --prefix web run build`

Run: `npm --prefix web run test:e2e`

Expected: 记录各命令通过/失败及失败摘要；不得为让基线变绿而修改迁移范围外代码。

- [ ] **Step 3: 记录当前工作区文件状态**

Run: `git status --short`

Expected: baseline 文档备注本计划开始前已存在的 dirty/untracked 文件都属于保留范围，不将它们当作迁移新增文件。

- [ ] **Step 4: 检查计划与基线文档**

Run: `git diff --check`

Expected: 无空白错误；baseline 中路径和脚本与仓库一致。

- [ ] **Step 5: 完成任务级审查**

只在用户授权执行实施计划后，复核本任务涉及的明确文件；任何与现有未提交文件冲突的提交先停下，不宽泛暂存。

## Task 2: 建立独立 Vue 迁移运行与测试环境

**Files:**
- Create: `web/vue-migration/index.html`
- Create: `web/vue-migration/src/main.ts`、`web/vue-migration/src/App.vue`、`web/vue-migration/src/app/router.ts`
- Create: `web/vite.migration.config.ts`
- Create: `web/tsconfig.vue.json`
- Create: `web/playwright.vue.config.ts`
- Create: `web/eslint.migration.config.js`、`web/stylelint.migration.config.js`
- Modify: `web/package.json`、`web/package-lock.json`
- Create: `web/vue-migration/src/test/setup.ts`
- Test: `web/vue-migration/src/App.test.ts`

**Interfaces:**
- Produces: `http://127.0.0.1:5174/demo` 等原始 URL 可由临时 Vue app 服务；测试、类型检查和 build 与 React 主入口隔离。
- Temporary scripts in `web/package.json`:
  - `dev:vue-migration`: `vite --config vite.migration.config.ts`
  - `lint:vue-migration`: ESLint against `vue-migration/src/**/*.{ts,vue}`, then Stylelint against `vue-migration/src/**/*.css`
  - `test:vue-migration`: `vitest run --config vite.migration.config.ts`
  - `typecheck:vue-migration`: `vue-tsc --noEmit -p tsconfig.vue.json`
  - `build:vue-migration`: run Vue typecheck, then `vite build --config vite.migration.config.ts --outDir ../dist-vue-migration`
  - `test:e2e:vue`: `playwright test --config playwright.vue.config.ts`

- [ ] **Step 1: 写 Vue app 根视图冒烟测试**

在 `App.test.ts` 使用 Vue Test Utils，断言 Vue 根应用挂载并渲染 RouterView 容器。

- [ ] **Step 2: 运行测试确认 Vue 配置尚未通过**

Run: `npm --prefix web run test:vue-migration -- src/App.test.ts`

Expected: 首次因 Vue 文件/插件或组件未就绪失败；不得影响现有 `npm --prefix web test`。

- [ ] **Step 3: 添加临时 Vue 构建、lint 配置与依赖**

添加 `vue`、`vue-router`、`element-plus`、`@element-plus/icons-vue`、`echarts`；开发依赖添加 `@vitejs/plugin-vue`、`@tailwindcss/vite`、`tailwindcss`、`@vue/test-utils`、`vue-tsc`、`eslint`、`eslint-plugin-vue`、`typescript-eslint`、`stylelint`、`stylelint-config-standard`。保留 React 依赖以供原入口运行；保留仓库根目录现有 Prettier 配置/格式化脚本。Tailwind 使用官方 Vite 插件，主题变量定义在 CSS。

配置 `vite.migration.config.ts` 的 root 为 `web/vue-migration/`、server host `127.0.0.1`、port `5174`、strictPort `true`，只加载 Vue/Tailwind 插件，添加 `@legacy` alias 指向既有 `web/src/`，复制现有 `/api/mqtt` proxy 规则和 Three.js 分包策略；Vitest 用 `jsdom`、setup file `src/test/setup.ts`，只包含 `src/**/*.test.ts`。临时 HTML 入口指向 `/src/main.ts`，迁移版 E2E 使用 5174 并访问标准 path；Playwright config 以 `http://127.0.0.1:5174` 为 baseURL，启动 `npm run dev:vue-migration`；build 输出单独到 `web/dist-vue-migration/`。迁移 ESLint 使用 `eslint-plugin-vue` 与 TypeScript flat config，Stylelint 检查迁移期 CSS。`playwright.vue.config.ts` 复制当前 Chrome 项目与 WebGL 参数，`webServer` 命令为 `npm run dev:vue-migration`。

- [ ] **Step 4: 通过冒烟测试并确认 React 基线未受影响**

Run: `npm --prefix web run test:vue-migration -- src/App.test.ts`

Run: `npm --prefix web run dev:vue-migration`

Expected: Vue 测试通过，5174 提供迁移入口；原 `npm --prefix web run build` 仍调用 React 配置并维持 Task 1 基线状态。

Run: `npm --prefix web run lint:vue-migration`

Expected: ESLint 和 Stylelint 检查通过；不对 React 代码启用迁移规则。

- [ ] **Step 5: 完成任务级审查**

Run: `git diff --check`

只有经用户授权后，才对明确的迁移脚手架文件做小范围提交；不暂存 React 当前改动。

## Task 3: 迁移认证服务、登录页与路由保护

**Files:**
- Create: `web/vue-migration/src/features/auth/vueAuthService.ts`
- Create: `web/vue-migration/src/features/auth/authServiceKey.ts`
- Create: `web/vue-migration/src/features/auth/LoginPage.vue`
- Create: `web/vue-migration/src/features/auth/vueAuthService.test.ts`
- Create: `web/vue-migration/src/features/auth/LoginPage.test.ts`
- Create: `web/vue-migration/src/app/router.test.ts`
- Modify: `web/vue-migration/src/app/router.ts`、`web/vue-migration/src/main.ts`、`web/vue-migration/src/App.vue`
- Reuse: `web/src/lib/supabase/client.ts`、`web/src/lib/supabase/guards.ts`

**Interfaces:**
- `AuthService`: `session: ComputedRef<Session | null>`、`isLoading: ComputedRef<boolean>`、`initialize(): Promise<void>`、`signIn(email: string, password: string): Promise<void>`、`signOut(): Promise<void>`、`dispose(): void`。
- `createAuthService(auth = supabase.auth): AuthService`：订阅 auth changes、初始化 session、登录和退出。
- `createVueRouter(auth: AuthService): Router`：lazy route imports；Ops 路由先等 auth 初始化，再执行登录跳转。

- [ ] **Step 1: 写 auth service 行为测试**

测试 `getSession()` 成功/失败、初始化事件与 auth event 竞态、sign-in 错误透传、sign-out 成功、重复 `initialize()` 只创建一个订阅、`dispose()` 取消订阅。特别断言若 `onAuthStateChange` 在 `getSession()` 未结束前触发，新事件 Session 胜出。

- [ ] **Step 2: 运行测试确认失败**

Run: `npm --prefix web run test:vue-migration -- src/features/auth/vueAuthService.test.ts`

Expected: FAIL，Vue auth service 尚不存在。

- [ ] **Step 3: 实现 auth service 和 app 级注入**

实现上方 `AuthService` 接口；auth callback 注册在 `getSession()` 之前，收到 auth event 后不得被旧初始化结果覆盖；应用销毁时 unsubscribe。`main.ts` 创建一个 service，将其提供给 Vue app 与 Router guard 共用。

- [ ] **Step 4: 写路由保护与登录页测试**

router 测试覆盖 8 个路径、通配路由重定向 `/demo`、未登录访问 `/ops` 子路径等待 session 后 replace 到 `/ops/login`、已登录访问 Ops 可渲染、`/ops/login` 和 `/demo` 不被保护。

登录页测试覆盖输入、必填/服务错误提示、提交调用 `signIn(email,password)`，登录成功进入 `/ops`；标签、focus 样式与当前键盘行为可用。

- [ ] **Step 5: 运行红灯并实现路由和登录视图**

Run: `npm --prefix web run test:vue-migration -- src/app/router.test.ts src/features/auth`

Expected: 新路由测试初始 FAIL；完成 `createVueRouter`、登录 SFC 和 `AuthService` 注入后 PASS。Ops 路由保持独立异步 chunk，未知路径仍 redirect `/demo`。

- [ ] **Step 6: 任务级回归**

Run: `npm --prefix web run typecheck:vue-migration`

Run: `npm --prefix web run test:vue-migration -- src/features/auth src/app src/App.test.ts`

Expected: 类型检查和 auth/router 测试通过；React auth 测试仍可由原测试命令执行。

- [ ] **Step 7: 完成任务级审查**

检查 Supabase schema/client 未变；仅用户授权后提交 task-owned 文件，禁止宽泛暂存。

## Task 4: 迁移 `/demo` 与共用数据组件

**Files:**
- Create: `web/vue-migration/src/components/{AsyncState,AlarmList,DeviceTable,MetricGrid,TrendPanel}.vue`
- Create: `web/vue-migration/src/features/dashboard/{DashboardPage,GreenhousePlan}.vue`
- Create: `web/vue-migration/src/features/dashboard/useDashboardVue.ts`
- Create: 上述组件对应的 `*.test.ts`
- Modify: `web/vue-migration/src/app/router.ts`
- Reuse unchanged: `dashboard/api.ts`、`selectors.ts`、`types.ts`、现有 CSS 中可复用的农业主题规则。

**Interfaces:**
- Vue props/emits 与现有组件调用合同对应：指标组件接收现有 metric 数据，趋势组件接收 `SensorReading[]`、`Metric`、`TimeRangeHours` 并 emit metric/range change。
- `useDashboardVue(greenhouseId: string, rangeHours: Ref<TimeRangeHours>)` 提供响应式 `snapshot`、`error`、`isLoading` 和 `refresh()`；轮询间隔仍为 60 秒，unmount 清 interval。

- [ ] **Step 1: 写公共组件和 `/demo` 页面测试**

测试 loading/error/empty/data 四类状态，指标标签和单位，告警级别可访问标签，设备表筛选/滚动语义，趋势 metric/range 控件和无效读数过滤；Dashboard 使用固定 Supabase mock 验证页面与 `loadDashboard` 查询。

- [ ] **Step 2: 运行测试确认失败**

Run: `npm --prefix web run test:vue-migration -- src/components src/features/dashboard`

Expected: Vue 组件不存在或预期内容缺失，测试 FAIL。

- [ ] **Step 3: 迁移组件、`useDashboardVue` 与 `/demo`**

用 Vue SFC `defineProps` / `defineEmits` 实现组件；复用纯 selectors/API，不改变查询/刷新节奏。`TrendPanel.vue` 用 ECharts 创建单指标折线图，遵循现有四个指标颜色 token、时间格式、6/24 小时选择、无数据态和屏幕阅读器摘要；只绘制传入的现有读数，实例在 unmount dispose，ResizeObserver/resize 监听清理。

复用 `/demo` 当前产品内容和原有主要布局，不把 Ops 新视觉改到 demo。

- [ ] **Step 4: 运行页面测试**

Run: `npm --prefix web run test:vue-migration -- src/components src/features/dashboard`

Expected: 所有新增 Vue 测试通过；趋势切换只使用已有数据，无数据时不渲染虚构序列。

- [ ] **Step 5: 运行浏览器回归**

Run: `npm --prefix web run test:e2e:vue -- --grep "demo dashboard"`

Expected: `web/e2e/dashboard.spec.ts` 的桌面和手机 `/demo` 用例均通过且无页面错误。

- [ ] **Step 6: 完成任务级审查**

Run: `git diff --check`；仅用户授权后提交本任务清单中的 Vue 文件/配置，不覆盖 React 组件。

## Task 5: 迁移 `/ui-preview` 设计预览

**Files:**
- Create: `web/vue-migration/src/features/preview/{UiPreviewPage,PreviewWorkbench}.vue`
- Create: `web/vue-migration/src/features/preview/{UiPreviewPage,PreviewWorkbench}.test.ts`
- Modify: `web/vue-migration/src/app/router.ts`
- Create: `web/e2e/ui-preview.spec.ts`
- Reuse unchanged: `previewData.ts`、`GreenhousePreviewModel.ts`、`ui-preview.css`

**Interfaces:**
- 保留现有六个 UI 方案预览与工作台交互状态；预览数据模型继续从 `previewData.ts` 导入，不复制 mock 内容。

- [ ] **Step 1: 写预览页状态与交互测试**

断言六套方案均可见，切换/选择方案的状态正确，工作台控制项能更新预览，不改变 URL 和其他页面。

- [ ] **Step 2: 运行测试确认失败**

Run: `npm --prefix web run test:vue-migration -- src/features/preview`

Expected: Vue preview components 未实现，测试 FAIL。

- [ ] **Step 3: 移植为 Vue SFC**

重用当前预览数据、尺寸和 3D 预览组件逻辑；把 React state/effect 转为 `ref`/`computed`/`watch`，保持原预览交互，不套用正式 Ops shell。

- [ ] **Step 4: 添加预览路由 E2E 测试**

创建 `ui-preview.spec.ts` 用例 `six preview designs can be opened and returned`：访问 `/ui-preview`，断言 `六套工作台设计方案` region 可见且 `进入方案` 按钮数为 6；点击第一个方案后断言 `返回方案选择` 可见，点击后回到方案列表。

- [ ] **Step 5: 运行组件与 E2E 浏览器检查**

Run: `npm --prefix web run test:vue-migration -- src/features/preview`

Run: `npm --prefix web run test:e2e:vue -- --grep "six preview designs"`

Expected: Vue 单测通过，预览页操作可用且不影响 `/demo` 或 `/ops`。

- [ ] **Step 6: 完成任务级审查**

Run: `git diff --check`；提交时只暂存 preview 相关迁移文件。

## Task 6: 迁移 Ops 工作区 shell、workspace 与主题设置

**Files:**
- Create: `web/vue-migration/src/features/ops/OpsLayout.vue`
- Create: `web/vue-migration/src/features/ops/{useOpsWorkspaceVue,useMqttHealthVue,useOpsAppearanceVue}.ts`
- Create: `web/vue-migration/src/features/ops/{OpsLayout,useOpsWorkspaceVue,useMqttHealthVue,useOpsAppearanceVue}.test.ts`
- Create: `web/vue-migration/src/features/ops/ops-vue.css`
- Modify: `web/vue-migration/src/app/router.ts`、`web/vue-migration/src/App.vue`、`web/vue-migration/src/index.css`
- Reuse unchanged: `opsAppearance.ts`、`mqttHealth.ts`、`alarmSelectors.ts`、`deviceSelectors.ts`

**Interfaces:**
- `OpsWorkspaceState`: `greenhouses: Ref<GreenhouseSummary[]>`、`greenhouseId: Ref<string>`、`isLoading: Ref<boolean>`、`error: Ref<Error|null>`、`retry(): void`、`setGreenhouseId(id: string): void`。
- `MqttHealthState`: `health`、`isLoading`、`error` refs；只在 `/ops/greenhouse` 外启动 10 秒 poll。
- `OpsAppearanceState`: 当前 `theme`、`fontSize`、`setTheme(theme: OpsThemeId)`、`setFontSize(size: number)`；保存键沿用 `tomato-ops-appearance:v1`，字号范围 12–18。

- [x] **Step 1: 写 service/composable 测试**

测试 workspace 加载/错误/retry/选中温室保留；MQTT 轮询成功/失败、重复请求防护、离开路由清理 timer、温室路由禁用；主题和字号读写、非法 localStorage 内容回退默认值。

- [x] **Step 2: 运行测试确认失败**

Run: `npm --prefix web run test:vue-migration -- src/features/ops`

Expected: composables 测试 FAIL。

- [x] **Step 3: 实现响应式服务和 Ops shell**

把 `listGreenhouses()` 与 `loadMqttHealth()` 包装为 Vue composables，不改变 API 和 60s/10s 节奏。路由 watcher 在 `/ops/greenhouse` 禁用 MQTT polling。Ops shell 提供同级导航、温室信息和状态区域、主题选择、字号滑条、响应式侧栏。

应用设计 spec 的六个颜色 token、字体层级及 14–18px 圆角；采用圆润但克制的面板，状态使用有文字/图标的标签。动效 160–220ms，支持 `prefers-reduced-motion`；不会用粒子或伪实时读数。Element Plus 控件统一映射主题 CSS variables，不裸用默认蓝紫主题；Tailwind v4 token 置于 `@theme`，业务状态颜色仍用语义变量。

- [x] **Step 4: 运行 composable/shell 测试**

Run: `npm --prefix web run test:vue-migration -- src/features/ops`

Expected: loading/error/empty/workspace、导航、主题/字号、timer dispose、键盘焦点测试全通过。

- [x] **Step 5: 完成任务级审查**

确认 `opsAppearance.ts` storage key 与结构未改、/demo CSS 未受影响；检查 `git diff --check`，仅暂存 shell/composable 文件。

## Task 7: 迁移 Ops 总览、设备和告警页面

**Files:**
- Create: `web/vue-migration/src/features/dashboard/OpsDashboardPage.vue`
- Create: `web/vue-migration/src/features/ops/{DevicesPage,AlarmsPage}.vue`
- Create: `web/vue-migration/src/features/dashboard/OpsDashboardPage.test.ts`
- Create: `web/vue-migration/src/features/ops/{DevicesPage,AlarmsPage}.test.ts`
- Modify: `web/vue-migration/src/app/router.ts`、`OpsLayout.vue`
- Reuse unchanged: dashboard API/types/selectors、`deviceSelectors.ts`、`alarmSelectors.ts`、Supabase query logic。

**Interfaces:**
- Ops overview consumes `OpsWorkspaceState`、`MqttHealthState`、`useDashboardVue` and current alarm/device APIs.
- Devices page preserves current search and type/status filters, model/connection/status/signal/last-report columns.
- Alarms page preserves severity filtering, acknowledge/resolve behavior and current DB/no-DB side effects.

- [x] **Step 1: 写三页的 Vue 交互测试**

总览断言空气温度、空气湿度、土壤湿度、光照、告警、设备、MQTT/网关和最近上报来源于 mock API 返回；页面清楚标注模拟，不硬编码在线。设备测试搜索/类型/状态筛选与维护/离线/未接入区分；告警测试筛选、确认、解决及错误提示。

- [x] **Step 2: 运行测试确认失败**

Run: `npm --prefix web run test:vue-migration -- src/features/dashboard/OpsDashboardPage.test.ts src/features/ops/DevicesPage.test.ts src/features/ops/AlarmsPage.test.ts`

Expected: 新页面测试 FAIL。

- [x] **Step 3: 实现三页 Vue 视图**

总览按农业运维优先级排版：温室/模拟/上报头部、四项环境指标、设备和告警/MQTT 概况、趋势与告警并列、完整宽度设备状态表；仅使用现有 API 和 selectors。不把模拟状态显示为真实在线。

设备和告警页面沿用现有筛选和动作，不改数据状态 enum/API；以 Element Plus table/forms/dialog/toast 支持交互，业务样式跟随 Ops 主题变量。

- [x] **Step 4: 单测与 Ops 浏览器 E2E**

Run: `npm --prefix web run test:vue-migration -- src/features/dashboard/OpsDashboardPage.test.ts src/features/ops/DevicesPage.test.ts src/features/ops/AlarmsPage.test.ts`

Run: `npm --prefix web run test:e2e:vue -- --grep "authenticated ops|device inventory|appearance"`

Expected: 页面数据、筛选、状态、告警闭环由本任务组件测试覆盖；匿名 Ops 重定向及 320px 设备台账滚动/键盘由 Playwright 覆盖。经过 MQTT 与温室页的完整认证跨页流程依赖 Task 8/9，统一在 Task 10 集成验收。

- [x] **Step 5: 完成任务级审查**

确认 `dashboard/api.ts`、Supabase types、状态语义和 alarm selectors 无业务改动；检查 diff 后只提交 Ops page 文件。

## Task 8: 迁移 MQTT 接入页

**Files:**
- Create: `web/vue-migration/src/features/ops/MqttIntegrationPage.vue`
- Create: `web/vue-migration/src/features/ops/MqttIntegrationPage.test.ts`
- Modify: `web/vue-migration/src/app/router.ts`
- Reuse unchanged: MQTT health API、`mqttHealth.ts`、现有 server proxy 和 `.env` contracts。

**Interfaces:**
- 读取与当前 React 页相同的健康/接入状态，保留不可用、未连接、错误、连接说明等明确状态，不模拟“已连接”。
- 不新增 MQTT broker 请求、topic 或消息写入。

- [x] **Step 1: 写 MQTT 页状态测试**

固定 `loadMqttHealth()` 返回成功、连接不可用、请求失败三种结果；断言标签/说明文案与现有状态语义对应，不泄漏 credentials。

- [x] **Step 2: 运行测试确认失败**

Run: `npm --prefix web run test:vue-migration -- src/features/ops/MqttIntegrationPage.test.ts`

Expected: Vue 组件未创建，测试 FAIL。

- [x] **Step 3: 实现 MQTT Vue 页面并接入路由**

维持原接口与服务器 `/api/mqtt` proxy，只迁移展示层；统一 Ops 色彩、字体和状态图标，键盘可访问。

- [x] **Step 4: 运行页面与 E2E 验收**

Run: `npm --prefix web run test:vue-migration -- src/features/ops/MqttIntegrationPage.test.ts`

Run: `npm --prefix web run test:e2e:vue -- --grep "MQTT unavailable"`

Expected: 未连接/不可用状态如实显示，无 console 错误，无横向溢出。

- [x] **Step 5: 完成任务级审查**

确认 `/api/mqtt` proxy、凭据处理与 MQTT data contract 未改；仅暂存 MQTT Vue 页面与测试。

## Task 9: 迁移温室空间和 Three.js 3D 场景

**Files:**
- Create: `web/vue-migration/src/features/ops/GreenhouseSpacePage.vue`
- Create: `web/vue-migration/src/features/ops/GreenhouseSpacePage.test.ts`
- Create: `web/vue-migration/src/features/greenhouse/GreenhouseScene.vue`
- Create: `web/vue-migration/src/features/greenhouse/GreenhouseScene.test.ts`
- Modify: `web/vue-migration/src/app/router.ts`、greenhouse CSS/theme integration
- Reuse unchanged: `greenhouseSpaceApi.ts`、`greenhouse/api.ts`、`layout.ts`、`simulation.ts`、`simulationApi.ts`、`sceneFactory.ts`、model types。

**Interfaces:**
- `GreenhouseScene.vue` props: `model`、`visibleLayers`、`simulatedDeviceStates`、`selectedDeviceId`、`reducedDetail`；emits `deviceSelect(deviceId)`、`deviceHover(deviceId|null, cursor|null)`。
- Scene lifecycle retains `createGreenhouseScene(canvas, model, options)` and returned `GreenhouseSceneHandle`; Vue owns only mounting, props synchronization, tooltip and cleanup.
- Space page continues calling the same `saveGreenhouseModel`/layout APIs and explicit `saveSimulatedSnapshot` action.

- [x] **Step 1: 写场景生命周期和模型 tooltip 测试**

mock `createGreenhouseScene`；断言挂载创建一次、model/layers/states/selection changes 调用对应 scene methods、pointer hover 显示设备名/用途/区域/型号/模拟状态、pointer leave 清除、unmount 必须调用 `dispose()`。

- [x] **Step 2: 写空间编辑和模拟上传测试**

断言尺寸输入/保存、reload 后使用 Supabase 返回的模型、点位筛选和节点选中、趋势联动；模拟情境只有用户点击上传后才调用本地-only RPC。非 loopback 或非模拟 source 显示错误，不发起写入。

- [x] **Step 3: 运行测试确认失败**

Run: `npm --prefix web run test:vue-migration -- src/features/greenhouse/GreenhouseScene.test.ts src/features/ops/GreenhouseSpacePage.test.ts`

Expected: 新 Vue greenhouse tests FAIL。

- [x] **Step 4: 实现 `GreenhouseScene.vue` 生命周期适配**

在 `onMounted` 初始化现有 scene factory；用 `watch` 同步 model、layer、device state 和 selection；在 `onBeforeUnmount` 调用 handle `dispose()` 并取消 Vue 自建 observer/RAF/listener。保留 canvas picking 与悬浮提示，不复制或重写 scene geometry/model algorithm。

- [x] **Step 5: 实现空间工作台视图**

迁移现有区域/尺寸编辑、保存/刷新、设备与传感器分类、图层开关、点位清单、悬浮说明和模拟情境。温室尺寸和设备点位数据保持真实模型坐标；overview 从已保存数据读取。模拟上传维持 loopback guard 与 replace batch RPC，不自动执行、不上传真实 Supabase。

- [x] **Step 6: 运行单测和温室浏览器验收**

Run: `npm --prefix web run test:vue-migration -- src/features/greenhouse src/features/ops/GreenhouseSpacePage.test.ts`

Run: `npm --prefix web run test:e2e:vue -- --grep "greenhouse"`

Expected: 保存刷新后尺寸仍在；桌面节点 hover 清晰显示设备名称/用途；3D 无 WebGL 时有 fallback；移动页面切换面板且无横向溢出；显式模拟上传/告警确认符合既有闭环。

- [x] **Step 7: 完成任务级审查**

检查没有修改 Supabase SQL/schema、`greenhouseSpaceApi.ts`、RPC 参数或模拟源 guard；scene test 验证 dispose 被调用；仅暂存本任务新增 Vue 与样式。

## Task 10: 切换正式入口并移除 React

**Files:**
- Modify: `web/index.html`、`web/vite.config.ts`、`web/package.json`、`web/package-lock.json`、`web/tsconfig*.json`、`web/playwright.config.ts`
- Create final lint configs: `web/eslint.config.js`、`web/stylelint.config.js` (move/rename the migration configs)
- Remove after Vue parity: `web/src/main.tsx`、`App.tsx`、`App.css`、React `router.tsx` and all migrated React `.tsx` components/tests
- Remove temporary: `web/vue-migration/`、`web/vite.migration.config.ts`、`web/tsconfig.vue.json`、`web/playwright.vue.config.ts`、`web/eslint.migration.config.js`、`web/stylelint.migration.config.js` after moving them to final config names
- Remove React lint: `web/.oxlintrc.json` and `oxlint` dependency after no React files remain
- Keep: pure domain/API/selectors/tests and Vue components.

**Interfaces:**
- Default `npm run dev`, `npm run test`, `npm run build`, `npm run test:e2e` operate only on Vue app.
- `index.html` mount element `#app`; production entry `src/main.ts`.

- [x] **Step 1: 确认完整 Vue 门槛已通过**

Run: `npm --prefix web run test:vue-migration`

Run: `npm --prefix web run typecheck:vue-migration`

Run: `npm --prefix web run build:vue-migration`

Run: `npm --prefix web run test:e2e:vue`

Expected: 所有路由、component tests、类型检查、迁移 build、E2E 均通过；任何失败先回到所属 Task 修复，不执行删除。

- [x] **Step 2: 写入口切换 smoke test**

将 Playwright 配置调整为默认 5173 Vue 主站后，运行 `/demo`、`/ops/login`、`/ops` 登录保护、`/ops/greenhouse` deep link refresh 冒烟断言。

- [x] **Step 3: 切换主入口和默认工具链**

让 `index.html` 指向 Vue `main.ts`；将正式 Vite config 改为 Vue/Tailwind plugin、保留当前 MQTT proxy 与 Three.js chunk splitting；正式 test include 只纳入 Vue SFC/纯 TS 测试；用 `vue-tsc` 替换只认 React JSX 的 app typecheck；将 `lint` 命令切为 ESLint(Vue/TypeScript) + Stylelint，继续使用仓库根 Prettier 格式化脚本。

- [x] **Step 4: 删除 React 运行时和已迁移 React tests**

先以 `rg` 扫描代码与配置中 `react`、`react-dom`、`react-router-dom`、`recharts`、`lucide-react`、React Testing Library、`@vitejs/plugin-react` 使用；确认零生产引用后删除依赖和 React 专属文件。逐个删除与之对应的已通过 Vue 测试，不删纯 API/selector tests。

- [x] **Step 5: 将 Vue app 与页面合入正式源码树**

把 `web/vue-migration/src/main.ts`、`App.vue`、`app/router.ts`、`index.css` 移至 `web/src/` 对应标准路径；把 `components/` 和各 `features/` 下 `.vue` 组件及 Vue 测试合并进原功能目录，保留纯 TS API/selectors/tests。替换全部 `@legacy` 临时 alias 为本地模块 import；先确认路径无重名覆盖，再删除迁移 root。

- [x] **Step 6: 清除临时迁移工具并更新锁文件**

删除临时 HTML/config/scripts；以 npm 更新 `package-lock.json`，确认正式 build 不含 React chunk。

- [x] **Step 7: 运行正式命令**

Run: `npm --prefix web run lint`

Run: `npm run format:check`

Run: `npm --prefix web run typecheck`

Run: `npm --prefix web test`

Run: `npm --prefix web run build`

Run: `npm --prefix web run test:e2e`

Expected: 正式 Vue lint/typecheck/unit/build/E2E 命令通过；`dist` 中无 React/React DOM/React Router 运行时。仓库级 `format:check` 因缺少 `shfmt v3.14.1` 无法执行；本次 Vue/TS 迁移文件的 Prettier 检查通过。

- [x] **Step 8: 任务级审查与精确提交**

独立审查已覆盖默认入口、lockfile、React 删除清单与主要路由；发现的退出后仍停留在 Ops 的 Important 回归已用单测和浏览器用例修复/覆盖。因该分支与工作区包含用户既有的未提交文件，本次不暂存、不创建提交。

## Task 11: 最终视觉、可访问性、响应式和运行文档验收

**Files:**
- Modify: `web/README.md`、根 `README.md`（仅本地网页启动说明需更新时）
- Test: existing `web/e2e/dashboard.spec.ts`、`web/e2e/greenhouse-space.spec.ts` and Vue unit tests
- Output: `web/test-results/` screenshots/logs (generated; do not commit unless repository policy requests)

**Interfaces:**
- Document only final Vue commands and existing Supabase env keys; do not publish credentials or alter startup scripts unless required by the new entrypoint.

- [x] **Step 1: 执行桌面端页面/主题/字体矩阵**

在宽屏逐页检查 8 个路由；Ops 分别验证 field/daylight/night-shift 三套主题及字号 12px、18px；记录截图与问题。

- [x] **Step 2: 执行窄屏与键盘矩阵**

以 320px、手机宽度、平板宽度检查无页面横向溢出、抽屉可打开关闭、表格可横向滚动、输入控件与按钮可键盘访问、focus ring 清楚、弹层不被裁切。

- [x] **Step 3: 验证错误与空状态**

mock 空数据库、请求失败、MQTT 不可用、session 初始化慢、WebGL 不可用、无趋势数据；所有状态都有准确解释和可用重试/降级路径。

- [x] **Step 4: 用 Playwright 保存最终截图与 console 结果**

Run: `npm --prefix web run test:e2e`

Expected: 所有 E2E 通过、无 JS console/page errors；截图确认留白、视觉层级、主题对比度和 3D 设备标签清晰。

- [x] **Step 5: 更新开发说明**

`web/README.md` 描述 Vue/Vite/Element Plus/Tailwind 技术、安装、环境变量、运行/测试/构建命令及本地 MQTT proxy；说明传感器/告警/设备状态仍是模拟数据。不得写入 Supabase anon key 或任何密码。

- [x] **Step 6: 最终验证与交接**

Run: `git diff --check`

Run: `npm run format:check`

Run: `git status --short`

Expected: 产品行为/测试矩阵通过；未提交文件全部可解释；Supabase migrations、SQL、MQTT backend、启动器中非必要文件未被更改。

## 实施次序

严格按 Task 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 执行。每个任务单独完成测试与审查后才能进入下一任务；Task 10 的 React 删除是唯一不可提前执行的切换点。执行前需用户确认此计划和执行方式。

## 官方技术文档参考

- [Vue 3 Composition API 生命周期](https://vuejs.org/api/composition-api-lifecycle.html)：3D 资源、timer、listener 的挂载与卸载管理。
- [Vue Router 4 异步导航守卫](https://router.vuejs.org/guide/advanced/navigation-guards.html)：受保护路由的 session 初始化和重定向。
- [Vue Router 4 路由懒加载](https://router.vuejs.org/guide/advanced/lazy-loading.html)：保留当前按页面拆分代码的行为。
- [Tailwind CSS Vite 安装](https://tailwindcss.com/docs/installation/using-vite)：使用一方 Vite 插件和 CSS `@theme` tokens。
