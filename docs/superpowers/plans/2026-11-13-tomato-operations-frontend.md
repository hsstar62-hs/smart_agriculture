# Tomato Operations Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade the existing React dashboard into a polished, responsive operations frontend for overview, devices, alarms, and MQTT diagnostics.

**Architecture:** Keep the existing Vite React application, Supabase query layer, authentication guard, and alarm RPCs. Add an authenticated operations shell with child routes that share greenhouse selection state; each page consumes existing typed dashboard data, while MQTT diagnostics consume a same-origin health endpoint and show an explicit unknown state when the bridge is unavailable.

**Tech Stack:** React 19, TypeScript, Vite, React Router 7, Supabase JS, Recharts, Lucide React, Vitest, Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-12-tomato-operations-frontend-redesign.md`

**范围调整：** 本阶段跳过图片生成、外部图片搜索和照片素材接入；保留现有数据界面与 CSS 视觉系统，等 MQTT 本地闭环验收后再评估是否需要实地照片。

## Global Constraints

- “本阶段只做本地开发和验收，不发布公网网页、不修改托管 Supabase、不做灌溉或其他执行器控制。”
- “`/demo` 是模拟数据只读演示；`/ops` 需要已授权的运维账号。继续遵循现有 RLS 和告警 RPC，不绕过后端授权。”
- “Broker/桥接状态只能来自桥接健康接口；如果接口不可用，显示‘未知/未连接’，不能用假状态表现为在线。”
- “MQTT 初期没有实体设备时，界面展示真实的‘等待首条遥测’；演示数据与硬件接入数据需清楚区分。”
- “第一版只读，不提供远程配置、固件升级、重启或控制操作。”
- 浏览器只使用 `VITE_SUPABASE_URL` 和 `VITE_SUPABASE_ANON_KEY`；不得使用 `service_role`、PAT、数据库密码或 MQTT 凭据。
- 保留 `/demo`、`/ops/login`、`/ops`；新增 `/ops/devices`、`/ops/alarms`、`/ops/integrations/mqtt`。
- MQTT health 的本地代理路径固定为 `/api/mqtt/healthz`；仅调用同源 HTTP，不让浏览器连接 TCP 1883。
- 保持首屏可扫描、可响应式使用；卡片圆角不超过 8px，不嵌套卡片，不用与项目无关的 Vite 素材。

## File Map

- `web/src/app/router.tsx`：公开演示、登录、授权运维 layout 与子路由。
- `web/src/features/ops/OpsWorkspaceContext.tsx`：授权运维区共用温室列表和当前温室选择。
- `web/src/features/ops/OpsLayout.tsx`：运维侧栏、顶部状态区、移动端导航与退出登录。
- `web/src/features/ops/OpsLayout.test.tsx`：导航激活、移动导航和共享温室选择行为。
- `web/src/features/dashboard/OpsDashboardPage.tsx`：总览页接入共享温室状态，复用现有指标、趋势、设备摘要和告警摘要。
- `web/src/features/dashboard/DashboardPage.tsx`、`web/src/features/dashboard/styles.css`：保留 `/demo` 只读入口并适配新的共享内容层级。
- `web/src/features/dashboard/types.ts`：兼容可选 `ingest_source: 'seed' | 'mqtt'` 字段，允许前端计划在数据库迁移尚未应用时独立构建。
- `web/src/features/ops/DevicesPage.tsx`、`DevicesPage.test.tsx`：设备搜索、类型/状态筛选、网关层级和数据状态。
- `web/src/features/ops/AlarmsPage.tsx`、`AlarmsPage.test.tsx`：运维告警筛选、详情信息与现有 RPC 状态流转。
- `web/src/features/ops/MqttIntegrationPage.tsx`、`MqttIntegrationPage.test.tsx`：Broker/bridge 状态、最近有效消息、主题/payload 示例及等待/错误状态。
- `web/src/features/ops/mqttHealth.ts`、`mqttHealth.test.ts`：`/api/mqtt/healthz` 健康合同及安全解析。
- `web/src/features/ops/MqttHealthProvider.tsx`、`MqttHealthProvider.test.tsx`：运维 layout 与 MQTT 页面共享健康数据和轮询状态。
- `web/src/features/ops/MqttHealthContext.ts`：MQTT 健康上下文和共享 hook。
- `web/src/index.css`、`web/src/features/ops/ops.css`：操作台颜色、排版、导航与响应式规则。
- `web/src/test/factories.ts`：为新增设备来源/遥测来源视图测试扩展工厂。
- `web/e2e/dashboard.spec.ts`：桌面和手机路由、只读/授权交互、无溢出验收。
- `web/vite.config.ts`：开发期间将 `/api/mqtt` 代理到 `http://127.0.0.1:1880`；生产代理不在本计划范围内。

---

### Task 1: Add Shared Operations Workspace and Protected Routes

**Files:**
- Create: `web/src/features/ops/OpsWorkspaceContext.tsx`
- Create: `web/src/features/ops/OpsWorkspaceContext.test.tsx`
- Create: `web/src/features/ops/OpsLayout.tsx`
- Create: `web/src/features/ops/OpsLayout.test.tsx`
- Modify: `web/src/app/router.tsx`
- Modify: `web/src/features/dashboard/OpsDashboardPage.tsx`
- Modify: `web/src/features/dashboard/OpsDashboardPage.test.tsx`

**Interfaces:**
- Consumes: `listGreenhouses(): Promise<GreenhouseSummary[]>`, `useAuth()`, and `OpsRoute`'s protected `<Outlet />`.
- Produces: `useOpsWorkspace(): { greenhouses: GreenhouseSummary[]; greenhouseId: string; setGreenhouseId(id: string): void; isLoading: boolean; error: Error | null; retry(): void }`.
- Produces routes `/ops` (index overview), `/ops/devices`, `/ops/alarms`, and `/ops/integrations/mqtt`, all nested below `OpsRoute` and `OpsLayout`.

- [x] **Step 1: Write workspace tests first**

Render the workspace provider with a route child and mock `listGreenhouses`. Assert loading until the promise settles, the first returned greenhouse is selected, calling `setGreenhouseId(second.id)` changes context state, an empty list yields `greenhouseId === ''`, and a rejected request exposes the original error with a working retry.

- [x] **Step 2: Run the workspace tests and verify RED**

Run: `npm --prefix web test -- OpsWorkspaceContext.test.tsx`

Expected: Vitest fails because the context module and `useOpsWorkspace` export do not yet exist.

- [x] **Step 3: Implement the shared greenhouse context**

Create a provider that calls `listGreenhouses()` on mount and retry, stores a selected greenhouse ID, selects the first greenhouse only when no valid selection exists, and never selects an ID absent from the latest list. Normalize unknown errors to `new Error('温室列表加载失败')`. Export the hook and throw `useOpsWorkspace must be used within OpsWorkspaceProvider` if called outside the provider.

- [x] **Step 4: Add shell and route tests before implementation**

Test that `/ops` is the active navigation item at the index route, `/ops/devices` selects “设备”, logout calls `signOut`, mobile navigation has a button with `aria-expanded` that opens/closes the route list, and choosing a greenhouse updates the shared provider state.

- [x] **Step 5: Implement operations layout and nested routing**

Add `OpsWorkspaceProvider` around the authenticated operations route tree. `OpsLayout` renders a sidebar with overview/devices/alarms/MQTT links, a compact header with greenhouse selection, a truthful connection state “状态待检查” (never “在线” without health data), and logout. Keep the mobile menu closed initially and close it after route navigation. Keep the existing demo masthead and route outside the operations shell. Task 6 replaces the temporary connection label with the shared bridge-health provider.

- [x] **Step 6: Update and verify the ops overview integration**

Refactor `OpsDashboardPage` to use `useOpsWorkspace()` instead of loading its own greenhouse list. Preserve its 24-hour default, existing `acknowledgeAlarm` / `resolveAlarm` behavior and `DashboardPage` shared content. Update the test wrapper to include the provider. Do not change `/demo` access or add direct alarm table writes.

Run: `npm --prefix web test -- OpsWorkspaceContext.test.tsx OpsLayout.test.tsx OpsDashboardPage.test.tsx auth.test.tsx`

Expected: shared selection, route guard, navigation, logout and existing alarm flows pass.

---

### Task 2: Establish Visual System and Greenhouse Identity

**Files:**
- Create: `web/src/features/ops/ops.css`
- Modify: `web/src/index.css`
- Modify: `web/src/features/ops/OpsLayout.tsx`
- Modify: `web/src/features/dashboard/DashboardPage.tsx`
- Modify: `web/src/features/dashboard/styles.css`
- Modify: `web/src/features/ops/OpsLayout.test.tsx`

**Interfaces:**
- Consumes: route shell from Task 1 and current dashboard color/status semantics.
- Produces: operations UI tokens for neutral surfaces, agricultural green, sensor blue/cyan, warning amber and critical red; `OpsLayout` and demo masthead use the same typography/status conventions.

- [x] **Step 1: Add visual assertions before styling**

Add Testing Library assertions that the operations shell has a named navigation landmark, a visible active page title, the greenhouse location “山西省运城市”, crop “番茄” and the greenhouse code. Assert the identity strip is compact text/icon content and does not replace the page heading or cover the navigation.

- [x] **Step 2: Run the new layout assertions and verify RED**

Run: `npm --prefix web test -- OpsLayout.test.tsx`

Expected: the new location and greenhouse identity assertions fail before the redesign is implemented.

- [x] **Step 3: Add the restrained operations visual system**

Define CSS variables for page background, work surface, border, primary text, muted text, green success, cyan telemetry, amber warning and red critical states. Use a compact fixed-width desktop sidebar, 8px-or-less controls/panels, visible focus rings, consistent 12–14px utility text and non-color status labels. Build a shallow greenhouse identity strip from Lucide iconography plus location, crop and greenhouse code; keep primary readings visible above the fold. Do not add photos, gradients or unrelated sample assets. Keep `/demo` read-only label visually distinct from `/ops`.

- [x] **Step 4: Verify responsive shell behavior**

Add viewport assertions for 1440px and 390px widths: desktop sidebar is visible, mobile navigation toggle is visible, the four status colors have accompanying text labels, and `document.documentElement.scrollWidth <= window.innerWidth`.

Run: `npm --prefix web test -- OpsLayout.test.tsx`

Expected: location/crop identity, keyboard navigation, responsive navigation and overflow assertions pass.

---

### Task 3: Refine the Overview for Operations Scanning

**Files:**
- Modify: `web/src/features/dashboard/DashboardPage.tsx`
- Modify: `web/src/features/dashboard/OpsDashboardPage.tsx`
- Modify: `web/src/features/dashboard/DashboardPage.test.tsx`
- Modify: `web/src/features/dashboard/OpsDashboardPage.test.tsx`
- Modify: `web/src/features/dashboard/types.ts`
- Modify: `web/src/components/MetricGrid.tsx`
- Modify: `web/src/components/TrendPanel.tsx`
- Modify: `web/src/components/DeviceTable.tsx`
- Modify: `web/src/features/dashboard/styles.css`

**Interfaces:**
- Consumes: `DashboardSnapshot`, existing `useDashboard(greenhouseId, rangeHours)`, current metric selectors, and `useOpsWorkspace()`.
- Produces: shared overview with four current metric readings, quality/time/source labels, 6/24-hour trend controls, device summary, unresolved-alarm summary, and separate loading/error/empty/stale states. `SensorReading.ingest_source` is optional and accepts `seed | mqtt`; missing values render “来源未标记”.

- [x] **Step 1: Add tests for overview content and actions**

Test that the ops overview shows location/crop, all four metric values with units, latest valid reading time/quality, `seed` as “模拟数据”, `mqtt` as “MQTT采集”, and missing source as “来源未标记”; also test 6/24-hour range controls, online/offline counts, open-alarm count, and links to `/ops/devices` and `/ops/alarms`. Verify `/demo` always keeps its “模拟数据” badge; no-reading data does not plot zero values; stale/error data retains the last valid snapshot with an explicit warning.

- [x] **Step 2: Run overview tests and verify RED**

Run: `npm --prefix web test -- DashboardPage.test.tsx OpsDashboardPage.test.tsx`

Expected: new summary-link, device-count and quality-label assertions fail before the overview changes.

- [x] **Step 3: Implement the overview hierarchy**

Keep the current typed Supabase API and `selectLatestReadings` selector. Add optional `ingest_source?: 'seed' | 'mqtt'` to `SensorReading` so this frontend can be built before the MQTT migration; render `seed` as “模拟数据”, `mqtt` as “MQTT采集”, and missing values as “来源未标记”. `/demo` always remains labeled simulated regardless of source metadata. Put greenhouse identity and current sampling state first, a stable four-column metric strip on wide screens, and chart plus alert summary in the next scan row. Show quality, source and time below every value. Filter unresolved alarms with `status !== 'resolved'`; never infer a new alarm from sensor values. Keep the device preview read-only and link to the full device route.

- [x] **Step 4: Preserve explicit data states and refresh semantics**

Keep `useDashboard` polling at 60,000 ms. On refresh errors retain the last successful snapshot and show the error; mark readings stale after two hours as current code does. Empty readings show an empty state and do not create synthetic chart points. Make the selected chart range control accessible and keep the chart container's height stable.

- [x] **Step 5: Verify overview and demo regressions**

Run: `npm --prefix web test -- DashboardPage.test.tsx OpsDashboardPage.test.tsx selectors.test.ts`

Expected: metric selection, chart ordering, demo read-only behavior, overview summaries and async states pass.

---

### Task 4: Implement Searchable Device Inventory

**Files:**
- Create: `web/src/features/ops/DevicesPage.tsx`
- Create: `web/src/features/ops/DevicesPage.test.tsx`
- Create: `web/src/features/ops/deviceSelectors.ts`
- Create: `web/src/features/ops/deviceSelectors.test.ts`
- Modify: `web/src/components/DeviceTable.tsx`
- Modify: `web/src/features/ops/ops.css`

**Interfaces:**
- Consumes: `Device[]` from `loadDashboard` and `useOpsWorkspace()`.
- Produces: `filterDevices(devices, { query, type, status }): Device[]`, with case-insensitive name/code/model search; filters `all | gateway | sensor_node` and `all | online | offline | maintenance`.

- [x] **Step 1: Write device selector tests**

Cover an empty query, matching code/name/model, case-insensitive matching, a query with no match, type filtering, status filtering and combined type/status/query filtering. Assert gateway parent/child association stays available from the original device IDs and `gateway_id` fields.

- [x] **Step 2: Run selector tests and verify RED**

Run: `npm --prefix web test -- deviceSelectors.test.ts`

Expected: Vitest reports that `deviceSelectors` is missing.

- [x] **Step 3: Implement the selector with typed filter options**

Add the exact filter union types and a pure `filterDevices` function. Do not change device status based on client guesses; compute a separate “数据陈旧” display when `last_seen_at` exceeds the agreed freshness window and retain the stored status text.

- [x] **Step 4: Add devices page behavior tests**

Mock `loadDashboard` with one gateway and two nodes. Verify the page displays protocol, hardware model, gateway relationship, signal strength and last-seen time; searching/filtering updates rows; loading, error, empty and no-match states are distinct; no remote-control button is rendered.

- [x] **Step 5: Implement the page and responsive list**

Use `useOpsWorkspace().greenhouseId` and `useDashboard(greenhouseId, 24)`. Add controlled search, type and status controls. Show the gateway as a parent row with its child nodes grouped below or linked by “接入网关 GW-01”. On narrow screens use grouped rows or a locally scrollable table wrapper; do not create page-level horizontal overflow.

- [x] **Step 6: Verify device behavior**

Run: `npm --prefix web test -- deviceSelectors.test.ts DevicesPage.test.tsx`

Expected: selector combinations, device hierarchy and all page states pass.

---

### Task 5: Add Filterable Alarm Operations

**Files:**
- Create: `web/src/features/ops/AlarmsPage.tsx`
- Create: `web/src/features/ops/AlarmsPage.test.tsx`
- Create: `web/src/features/ops/alarmSelectors.ts`
- Create: `web/src/features/ops/alarmSelectors.test.ts`
- Modify: `web/src/components/AlarmList.tsx`
- Modify: `web/src/features/ops/ops.css`

**Interfaces:**
- Consumes: `Alarm[]`, `acknowledgeAlarm(id)`, `resolveAlarm(id)`, `useOpsWorkspace()` and the protected route.
- Produces: `filterAlarms(alarms, { status, severity }): Alarm[]`; the page calls only the existing RPC wrappers and immediately refreshes after success.

- [x] **Step 1: Write alarm selector tests**

Cover status `all | open | acknowledged | resolved`, severity `all | info | warning | critical`, combined filters and an empty result. Verify selector output preserves newest-first `opened_at` order.

- [x] **Step 2: Run alarm selector tests and verify RED**

Run: `npm --prefix web test -- alarmSelectors.test.ts`

Expected: Vitest reports that `alarmSelectors` is missing.

- [x] **Step 3: Implement selectors and page tests**

Implement deterministic status/severity filtering. Test row details (title, device, actual/threshold values, opened time), pending state, RPC error state, success refresh, and that a resolved alarm has no action button. Test that `/demo` still has no action button.

- [x] **Step 4: Implement the alarm page and safe interactions**

Use `useDashboard(greenhouseId, 24)`, the existing `acknowledgeAlarm` and `resolveAlarm` functions, and refresh after successful RPC. Do not issue `.update()` to `alarms`; do not add a “create alarm” or device control action. Keep severity/status understandable without color alone, and put operation errors beside the affected alarm.

- [x] **Step 5: Verify alarm functionality and RPC contract**

Run: `npm --prefix web test -- alarmSelectors.test.ts AlarmsPage.test.tsx api.test.ts OpsDashboardPage.test.tsx`

Expected: filter, state-transition, error, pending, refresh and demo-read-only assertions pass.

---

### Task 6: Add MQTT Integration Diagnostics UI

**Files:**
- Create: `web/src/features/ops/mqttHealth.ts`
- Create: `web/src/features/ops/mqttHealth.test.ts`
- Create: `web/src/features/ops/MqttHealthProvider.tsx`
- Create: `web/src/features/ops/MqttHealthProvider.test.tsx`
- Create: `web/src/features/ops/MqttIntegrationPage.tsx`
- Create: `web/src/features/ops/MqttIntegrationPage.test.tsx`
- Modify: `web/src/app/router.tsx`
- Modify: `web/src/vite.config.ts`
- Modify: `web/src/features/ops/OpsLayout.tsx`
- Modify: `web/src/features/ops/ops.css`

**Interfaces:**
- Consumes: same-origin `GET /api/mqtt/healthz` JSON with `{ status: 'ok' | 'degraded'; brokerConnected: boolean; ingestDegraded: boolean; startedAt: string; lastMessageAt: string | null; lastMessageDeviceCode: string | null; acceptedCount: number; rejectedCount: number }`.
- Produces: `loadMqttHealth(fetcher = fetch): Promise<MqttHealth>`; `useMqttHealth(): { health: MqttHealth | null; isLoading: boolean; error: Error | null }`; one 10-second poll shared by `OpsLayout` and MQTT page; page states `loading | connected | waiting | stale | disconnected | ingest_retrying | error` and a topic/payload copy example.

- [x] **Step 1: Write health parser tests**

Test a valid payload, broker disconnected, `ingestDegraded` true, invalid/missing fields, invalid timestamps, non-integer/negative counts, a rejected HTTP response and a network error. Assert that no object contains or displays credentials and that connected-but-ingest-degraded is not reported as fully healthy.

- [x] **Step 2: Run parser tests and verify RED**

Run: `npm --prefix web test -- mqttHealth.test.ts`

Expected: Vitest reports the health module and parser are missing.

- [x] **Step 3: Implement a bounded health fetch**

Implement the exact type above, runtime validation, `GET /api/mqtt/healthz`, and a 3-second `AbortSignal.timeout(3000)`. Throw a useful error for malformed/non-2xx responses; do not convert failure into “connected”.

- [x] **Step 4: Add page tests before rendering the new route**

Mock the health provider and verify “等待首条遥测” when broker is connected but `lastMessageAt` is null, “Broker在线” and the last message metadata when present, “数据陈旧” after two hours, “入库重试中” when `ingestDegraded` is true, “未连接” when Broker is disconnected, and an unknown/error state for timeout/HTTP errors. Verify the sample topic is `yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/STM32-T01/telemetry`; sample payload uses the agreed schema and contains no username/password/key. Verify the copy button copies the displayed topic/payload and announces success.

- [x] **Step 5: Implement one shared bridge-health poll**

Add `MqttHealthProvider` with one immediate fetch and a 10-second interval, clearing the interval on unmount. It retains last successful health on a transient fetch error while exposing the error separately. Treat a message older than two hours as stale, consistent with the existing device freshness window. `OpsLayout` consumes this provider to show `入库重试中` when `ingestDegraded`, `Broker在线` only when `brokerConnected` is true, `等待首条遥测` when connected with no `lastMessageAt`, `数据陈旧` when the last accepted message exceeds two hours, and `未知/未连接` for error/disconnected health. The MQTT page consumes the same state; it must not start a second poll and must not label simulator activity as proof that a physical gateway is online.

- [x] **Step 6: Implement route and Vite development proxy**

Add `/ops/integrations/mqtt`; place `MqttHealthProvider` around the protected operations layout so the header and page share it. Add a Vite dev proxy from `/api/mqtt` to `http://127.0.0.1:1880`, stripping the prefix so `/api/mqtt/healthz` reaches `/healthz`. The page reports MQTT message activity, not “physical gateway online”; a local simulator message must never be presented as proof of a real gateway.

- [x] **Step 7: Verify diagnostics behavior**

Run: `npm --prefix web test -- mqttHealth.test.ts MqttHealthProvider.test.tsx MqttIntegrationPage.test.tsx OpsLayout.test.tsx`

Expected: all health states, payload copy, protected route navigation and no-secret checks pass.

---

### Task 7: Complete Browser and Visual Acceptance

**Files:**
- Modify: `web/e2e/dashboard.spec.ts`
- Modify: `web/README.md`
- Modify: `web/src/features/ops/ops.css`
- Modify: `web/src/features/dashboard/styles.css`

**Interfaces:**
- Consumes: final routes, existing local Supabase credentials, and the development MQTT proxy.
- Produces: repeatable acceptance evidence at 1440×900 and 390×844 for demo, operations and MQTT unavailable states.

- [x] **Step 1: Extend Playwright routes and permissions tests**

Verify `/demo` visibly says “模拟数据” and has no alarm action or actuator controls; anonymous `/ops` redirects to `/ops/login`; authenticated test state can navigate overview/devices/alarms/MQTT; MQTT unavailable produces “未连接/未知” rather than “在线”.

- [x] **Step 2: Add responsive viewport checks and screenshots**

At 1440×900 and 390×844 inspect overview, devices and MQTT page. Assert `document.documentElement.scrollWidth <= window.innerWidth`, primary page headings are visible, nav is usable, chart height is stable, no labels or buttons overlap, and long device codes remain within their row. Capture screenshots with `testInfo.outputPath` and visually inspect both desktop/mobile outputs.

- [x] **Step 3: Update local startup documentation**

Keep current local Supabase commands and explain that `/ops/integrations/mqtt` remains “未知/未连接” until the separate local bridge service is running. State that a browser cannot connect to TCP 1883, and the Vite proxy is only for local development. Reiterate that frontend `.env.local` must contain only the Supabase URL and anon key.

- [x] **Step 4: Run frontend verification**

Run: `npm --prefix web test`

Run: `npm --prefix web run lint`

Run: `npm --prefix web run build`

Run: `npm --prefix web run test:e2e`

Expected: unit tests, lint, production build and Playwright complete without failures; screenshots show usable desktop/mobile layouts.

## Spec Coverage Review

- Authenticated operations shell and routes: Task 1.
- Greenhouse identity, high-information operations layout and responsive palette: Task 2.
- Latest values, units, quality, trend, device counts, alert summary and async states: Task 3.
- Search/type/status filters and ZigBee gateway-to-STM32 hierarchy: Task 4.
- Alert status/severity filters and safe RPC-only state transitions: Task 5.
- MQTT connection/waiting/error state, sample topic/payload and no credentials: Task 6.
- Demo remains read-only; mobile/desktop behavior and local-only setup: Tasks 1–7.

## References

- [React Router Nested Routes](https://reactrouter.com/start/declarative/routing)
- [Supabase React Auth](https://supabase.com/docs/guides/auth/quickstarts/react)
- [Recharts](https://recharts.org/)
- [Lucide React](https://lucide.dev/guide/packages/lucide-react)
