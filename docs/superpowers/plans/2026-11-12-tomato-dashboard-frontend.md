# Tomato Agriculture Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task with verification checkpoints. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为运城番茄智慧农业系统交付一个本地可运行的 React 大屏，支持公开模拟演示、单账号登录运维、监测查看和告警处理。

**Architecture:** 在仓库的 `web/` 目录建立 Vite React TypeScript 单页应用，`/demo` 与 `/ops` 共用只读仪表盘组件。Supabase RLS 限制公开模拟数据和运维数据的范围；运维告警只能通过校验状态流转的数据库 RPC 修改。

**Tech Stack:** Vite、React、TypeScript、React Router、Supabase JS、Recharts、Lucide React、Vitest、React Testing Library、Playwright、Supabase CLI、PostgreSQL 17、pgTAP。

**Spec:** `docs/superpowers/specs/2026-11-12-tomato-dashboard-design.md`

## Global Constraints

- “第一阶段在本地开发和验收，部署另行安排。”
- “匿名 SELECT 策略仅允许读取 `is_demo = true` 的温室；设备、读数和告警通过所属温室关系，只允许读取演示温室下的数据。”
- “客户端不得直接 UPDATE 告警表；通过两个窄权限 RPC 完成 `open → acknowledged` 和 `acknowledged → resolved` 两步状态流转。”
- “浏览器端不得包含 `service_role` key、PAT、数据库密码或任何可绕过 RLS 的凭据。”
- “页面每 60 秒轮询一次；操作成功后立即刷新受影响的告警数据。第一版不依赖 Supabase Realtime。”
- “趋势默认展示最近 24 小时；当前模拟数据约覆盖 25 小时，实际可展示范围以已有数据为准。”
- “大屏优先布局，同时适配手机查看和告警操作。”
- 不实现设备配置写入、灌溉/施肥控制或其他执行器命令。
- 本地数据库只能用带 `--local` 的命令重置；不得对远端项目执行 `db reset`，本计划不推送远端迁移。

## File Map

- `supabase/migrations/20261112000000_tomato_dashboard_access_security.sql`：演示标记、私有运维允许名单、RLS 策略和两个告警 RPC。
- `supabase/seed.sql`：将现有演示温室明确标记为 `is_demo = true`，保持当前模拟读数可重复导入。
- `supabase/config.toml`：关闭本地 Supabase Auth 公开注册并设置本地 Vite 回调地址。
- `supabase/tests/tomato_dashboard_access_test.sql`：pgTAP 数据范围、角色权限和告警状态流转测试。
- `web/`：独立 Vite 应用、依赖锁文件、环境变量示例和开发说明。
- `web/src/lib/supabase/client.ts`：浏览器 Supabase 客户端，只读取 URL 与公开 anon/publishable key。
- `web/src/features/auth/`：会话上下文、登录表单和运维路由守卫。
- `web/src/features/dashboard/`：数据库类型、查询 API、展示数据转换和仪表盘页面。
- `web/src/components/`：指标、趋势图、设备清单、告警表和加载/空/错误状态组件。
- `web/src/test/`：Vitest 设置、模拟记录工厂和组件/数据转换测试。
- `web/e2e/`：Playwright 演示页、路由保护和响应式浏览器验收。
- `web/README.md`：启动本地 Supabase、配置本地环境变量、创建本地运维账号和运行验证的步骤。

---

### Task 1: Lock Down Demo and Operator Data Access

**Files:**
- Create: `supabase/tests/tomato_dashboard_access_test.sql`
- Create: `supabase/migrations/20261112000000_tomato_dashboard_access_security.sql`
- Modify: `supabase/seed.sql`
- Modify: `supabase/config.toml`

**Interfaces:**
- Consumes: `greenhouses`, `devices`, `sensor_readings`, `alarms` and the existing seed in `supabase/migrations/20261111000000_tomato_agriculture_schema.sql` and `supabase/seed.sql`.
- Produces: `greenhouses.is_demo`; `private.operator_allowlist(user_id uuid primary key)`; `private.is_operator()`; `public.acknowledge_alarm(p_alarm_id uuid)`; `public.resolve_alarm(p_alarm_id uuid)`; separate demo and operator SELECT policies.

- [x] **Step 1: Add pgTAP assertions before changing the migration**

Add assertions that `greenhouses.is_demo` exists, defaults to false, and the seeded `YC-TOMATO-01` row is true; RLS remains enabled; anon can read demo records but cannot read rows belonging to a false-demo greenhouse; an allowlisted authenticated UUID can read real greenhouse records; a non-allowlisted authenticated UUID cannot; authenticated has no direct UPDATE privilege on alarms; anon/PUBLIC cannot execute either RPC; authenticated can execute both RPCs.

Use deterministic fixture IDs `11111111-1111-4111-8111-111111111111` for the operator, `22222222-2222-4222-8222-222222222222` for a non-operator, and `33333333-3333-4333-8333-333333333333` for the test alarm. Insert `TEST-OPS-REAL` with `is_demo = false`, one linked device, one reading and one open alarm before switching roles. Set authenticated claims with `select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true)` for the operator and corresponding `22222222-2222-4222-8222-222222222222` claims for the non-operator. Always `reset role` before fixture cleanup or subsequent assertions.

The state-machine assertions must verify that the operator can acknowledge the fixture alarm, that the row gets `status = 'acknowledged'`, a non-null `acknowledged_at`, and `acknowledged_by = '运维账号'`; then resolve it and verify `status = 'resolved'` and `resolved_at`. Verify that resolving an open alarm, acknowledging the same alarm twice, resolving twice, and calling either RPC as the non-operator are rejected. Verify that direct table UPDATE is rejected even for the operator.

- [x] **Step 2: Run the new security test and confirm the expected RED result**

Run: `npx supabase start`

Run: `npx supabase test db`

Expected: the new assertions fail because `is_demo`, the operator allowlist, narrowed RLS policies and alarm RPCs do not exist yet. A Docker/database startup failure is an environment failure, not a valid RED result.

- [x] **Step 3: Create the additive security migration**

Add `is_demo boolean not null default false`, update only `YC-TOMATO-01` to true, and create the non-API-exposed `private` schema and `operator_allowlist`. Do not store an email or display name in the allowlist. Enable RLS on the private table and revoke direct access to it from `anon` and `authenticated`.

Create `private.is_operator()` as a `STABLE SECURITY DEFINER` helper with `search_path = pg_catalog` that compares fully qualified `auth.uid()` with `private.operator_allowlist.user_id`. Revoke its default function access, grant `USAGE` on schema `private` and execute on this helper only to `authenticated` so the authenticated RLS policies can use it. Keep `private` absent from `[api].schemas` in `supabase/config.toml`.

Replace each existing broad SELECT policy with a demo policy (`is_demo = true`, including relationship checks for devices, readings and alarms) and a separate authenticated operator policy (`private.is_operator()`). Keep `anon`/`authenticated` table grants read-only; do not add direct table UPDATE grants.

Create `public.acknowledge_alarm(uuid)` and `public.resolve_alarm(uuid)` as narrow `SECURITY DEFINER` functions with `search_path = pg_catalog` and fully qualified table/function references. Each function rejects a missing or non-allowlisted `auth.uid()`, locks the target alarm row, validates exactly one allowed source state, updates only the state/timestamp fields for that transition, and returns SQLSTATE `42501` for an unauthorized caller or `P0001` for a missing alarm/invalid transition. The acknowledgement RPC writes the generic label `运维账号`. Revoke execute from `PUBLIC` and `anon`; grant execute to `authenticated` only.

Set local `[auth].enable_signup = false`, `site_url = "http://127.0.0.1:5173"` and `additional_redirect_urls = ["http://localhost:5173"]` in `supabase/config.toml`.

- [x] **Step 4: Mark the synthetic greenhouse as demo data**

Add `is_demo` to the greenhouse insert in `supabase/seed.sql`, insert it as `true`, and update the field on `ON CONFLICT (code)`. Do not change the seed's greenhouse/device codes, rolling 25 hourly timestamps or alarm contents.

- [x] **Step 5: Apply locally and verify GREEN**

Run: `npx supabase db reset --local`

Run: `npx supabase test db`

Expected: schema, seed and dashboard-access pgTAP assertions pass. `--local` is required; never remove this flag or substitute a remote reset.

---

### Task 2: Bootstrap the Frontend and Test Harness

**Files:**
- Create: `web/package.json`, `web/package-lock.json`, `web/index.html`, `web/vite.config.ts`, `web/tsconfig.json`, `web/src/main.tsx`, `web/src/App.tsx`, `web/.env.example`
- Create: `web/src/test/setup.ts`
- Modify: `web/.gitignore`

**Interfaces:**
- Consumes: approved stack and the existing repository with no frontend or root package manifest.
- Produces: a standalone React TypeScript app in `web/`; scripts `dev`, `build`, `test`, and `test:e2e`.

- [x] **Step 1: Scaffold the app into the new `web/` directory**

Run from the repository root: `npm create vite@latest web -- --template react-ts`

Then run: `npm install --prefix web`

- [x] **Step 2: Add the approved runtime and test dependencies**

Run: `npm install --prefix web @supabase/supabase-js react-router-dom recharts lucide-react`

Run: `npm install --prefix web --save-dev vitest @testing-library/react @testing-library/user-event @testing-library/jest-dom jsdom @playwright/test`

Commit the generated `web/package-lock.json`; do not commit `web/.env.local` or any real key.

- [x] **Step 3: Configure Vitest, browser test scripts and environment template**

Set `test` to `vitest run`, `test:e2e` to `playwright test`, configure Vitest with the `jsdom` environment and `src/test/setup.ts`, and register `@testing-library/jest-dom` in that setup file. Add `web/.env.example` with only:

```dotenv
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=
```

Confirm the generated `web/.gitignore` ignores `.env.local`, `node_modules` and `dist`; add `playwright-report/` and `test-results/` to it. Add a Vitest smoke test asserting the root app renders its dashboard route heading.

- [x] **Step 4: Verify the scaffold independently**

Run: `npm --prefix web test`

Run: `npm --prefix web run build`

Expected: the smoke test passes and Vite emits a production bundle into `web/dist`.

---

### Task 3: Implement Typed Supabase Queries and Dashboard Selectors

**Files:**
- Create: `web/src/lib/supabase/client.ts`
- Create: `web/src/features/dashboard/types.ts`
- Create: `web/src/features/dashboard/api.ts`
- Create: `web/src/features/dashboard/selectors.ts`
- Create: `web/src/features/dashboard/selectors.test.ts`
- Create: `web/src/features/dashboard/api.test.ts`
- Create: `web/src/test/factories.ts`

**Interfaces:**
- Consumes: the four public table contracts and demo/operator access policies from the approved spec and Task 1 migration.
- Produces: `Metric`, `Greenhouse`, `Device`, `SensorReading`, `Alarm`, `DashboardSnapshot`, `listGreenhouses()`, `loadDashboard(greenhouseId, sinceIso)`, `selectLatestReadings(readings)` and `toTrendSeries(readings, metric)`.

- [x] **Step 1: Write selector tests for latest values and ordered chart points**

Define `Metric` as `'air_temperature' | 'air_humidity' | 'soil_moisture' | 'light_intensity'` and `TimeRangeHours` as `6 | 24`. Define `selectLatestReadings(readings: SensorReading[]): Partial<Record<Metric, SensorReading>>` to select the newest `recorded_at` row per metric and ignore `quality = 'invalid'`. Define `toTrendSeries(readings: SensorReading[], metric: Metric): Array<{ recordedAt: string; value: number }>` to filter one metric and sort ascending by `recorded_at`.

Test two readings per metric, out-of-order input, an invalid newest reading, an empty array, and a missing metric. Example expected result:

```ts
expect(toTrendSeries(readings, 'air_temperature')).toEqual([
  { recordedAt: '2026-11-12T09:00:00Z', value: 21.5 },
  { recordedAt: '2026-11-12T10:00:00Z', value: 22.1 },
]);
```

- [x] **Step 2: Run selector tests and confirm they fail because the selectors are absent**

Run: `npm --prefix web test -- selectors.test.ts`

Expected: Vitest reports the missing selector module/exports.

- [x] **Step 3: Add database types, deterministic selectors and a test data factory**

Use the exact snake_case column names returned by Supabase. `DashboardSnapshot` contains `{ greenhouse, devices, readings, alarms, fetchedAt }`. The factory returns a complete valid `SensorReading` when given `Partial<SensorReading>` overrides and uses a fixed UTC timestamp so tests do not depend on wall-clock time.

- [x] **Step 4: Write query tests before implementing the data API**

Mock the Supabase client and assert that `listGreenhouses()` selects the greenhouse display columns and relies on RLS instead of a client-side `is_demo` filter. Assert that `loadDashboard(id, sinceIso)` filters alarms by `greenhouse_id`, limits alarms to the newest 100, selects devices by greenhouse, filters readings by those device IDs and `recorded_at >= sinceIso`, orders readings ascending, and returns empty readings without issuing `.in()` when the greenhouse has no devices. Assert that a Supabase error is returned as a rejected promise with the original message preserved.

- [x] **Step 5: Run the API test to verify RED, then implement queries and the client**

Run: `npm --prefix web test -- api.test.ts`

Expected: it fails because the API/client exports are missing. Then implement `client.ts` from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; fail fast with the exact message `缺少 VITE_SUPABASE_URL 或 VITE_SUPABASE_ANON_KEY` if either is unset. Do not add service-role, PAT or database credentials to this module.

Implement `loadDashboard` using a greenhouse lookup, its device list, an alarm query with `.order('opened_at', { ascending: false }).limit(100)`, and a readings query filtered by the selected device IDs and lower time bound with a 500-row limit. If no devices exist, return `readings: []` without sending an empty `.in()` filter. Return query errors to the caller without converting them into empty data.

- [x] **Step 6: Verify the data layer**

Run: `npm --prefix web test -- selectors.test.ts api.test.ts`

Expected: all selector and query-contract tests pass.

---

### Task 4: Add Single-Account Login and Protected Routing

**Files:**
- Create: `web/src/app/router.tsx`
- Create: `web/src/features/auth/AuthProvider.tsx`
- Create: `web/src/features/auth/LoginPage.tsx`
- Create: `web/src/features/auth/OpsRoute.tsx`
- Create: `web/src/features/auth/auth.test.tsx`
- Modify: `web/src/main.tsx`, `web/src/App.tsx`

**Interfaces:**
- Consumes: `supabase` from `src/lib/supabase/client.ts`.
- Produces: `useAuth(): { session: Session | null; isLoading: boolean; signIn(email: string, password: string): Promise<void>; signOut(): Promise<void> }`; routes `/demo`, `/ops/login`, and `/ops`.

- [x] **Step 1: Add tests for session loading, login and route protection**

Mock `supabase.auth.getSession`, `onAuthStateChange`, `signInWithPassword` and `signOut`. Verify that `/ops` shows a loading state until the session check completes, redirects a missing session to `/ops/login`, renders the protected outlet for a session, and that login calls `signInWithPassword({ email, password })`. Verify there is no sign-up action or registration route.

- [x] **Step 2: Run the auth tests and confirm they fail before implementation**

Run: `npm --prefix web test -- auth.test.tsx`

Expected: the router, provider and guard imports are missing.

- [x] **Step 3: Implement the auth context and router**

Load the initial session with `getSession()`, subscribe once to `onAuthStateChange`, unsubscribe on unmount, and expose the four declared values/functions. Login errors remain visible on the form; logout clears the session and navigates to `/ops/login`. `/demo` is public; `/ops` uses `OpsRoute`; `/ops/login` redirects an existing session to `/ops`.

Use generic visible identity text `运维账号`; do not render or write the user's email into alarms. The UI route guard is for navigation only; the Task 1 RLS policies remain the authorization boundary.

- [x] **Step 4: Verify authentication behavior**

Run: `npm --prefix web test -- auth.test.tsx`

Expected: loading, redirect, login, logout and no-signup assertions pass.

---

### Task 5: Build the Read-Only Dashboard Shared by Demo and Ops

**Files:**
- Create: `web/src/features/dashboard/useDashboard.ts`
- Create: `web/src/features/dashboard/DashboardPage.tsx`
- Create: `web/src/components/MetricGrid.tsx`
- Create: `web/src/components/TrendPanel.tsx`
- Create: `web/src/components/DeviceTable.tsx`
- Create: `web/src/components/AlarmList.tsx`
- Create: `web/src/components/AsyncState.tsx`
- Create: `web/src/styles.css`
- Create: `web/src/features/dashboard/DashboardPage.test.tsx`
- Modify: `web/src/app/router.tsx`

**Interfaces:**
- Consumes: `loadDashboard`, selectors, auth route and the `DashboardSnapshot` types.
- Produces: `useDashboard(greenhouseId: string, rangeHours: TimeRangeHours)` and a read-only `/demo` dashboard with a shared view that `/ops` can configure in Task 6.

- [x] **Step 1: Write dashboard tests for data states and visible readings**

Mock `loadDashboard` and test: initial loading indicator; greenhouse with metrics, chart points, devices and alarms; no readings; first-load query error; and a failed 60-second refresh while retaining the last snapshot and showing a stale-data warning. Test that latest `quality = 'invalid'` readings are not shown as current metric cards.

Treat readings older than two hours from `recorded_at` as stale, matching two missed hourly demo samples. Show the newest data timestamp and last successful fetch time separately.

- [x] **Step 2: Run dashboard tests and confirm they fail**

Run: `npm --prefix web test -- DashboardPage.test.tsx`

Expected: the dashboard and component imports do not exist.

- [x] **Step 3: Implement polling and explicit async states**

`useDashboard(greenhouseId: string, rangeHours: TimeRangeHours)` calls `loadDashboard(greenhouseId, sinceIso)` immediately and every 60,000 ms, cancels its timer on unmount or key changes, and preserves the last successful snapshot if a later poll fails. `AsyncState` renders distinct loading, empty, initial-error and stale-warning states. Retrying invokes `loadDashboard` immediately.

- [x] **Step 4: Implement the shared information layout**

Place a compact header with mode, greenhouse name and last-update time first; show links to `/demo` and `/ops/login`; show four latest metric values with units and quality; place a Recharts line chart for the selected metric and time range beside the device status table on desktop; place the alarm list below. Default the chart to `air_temperature` and the 24-hour range. Use Lucide icons where an icon is useful, green for healthy state and amber/red for warning/critical states, with neutral page surfaces and no marketing hero. Keep card corners at 8px or less.

On mobile, metrics use a stable two-column grid, and chart, devices and alarms stack vertically without horizontal page overflow. Give charts a fixed responsive container height so loading, labels and data changes do not shift the page.

- [x] **Step 5: Verify dashboard components**

Run: `npm --prefix web test -- DashboardPage.test.tsx`

Expected: all five async/data-state scenarios pass and chart/device/alarm headings are accessible by role.

---

### Task 6: Add Ops Filters and the Alarm State Machine UI

**Files:**
- Create: `web/src/features/dashboard/OpsDashboardPage.tsx`
- Create: `web/src/features/dashboard/OpsDashboardPage.test.tsx`
- Modify: `web/src/features/dashboard/api.ts`, `web/src/components/AlarmList.tsx`, `web/src/app/router.tsx`

**Interfaces:**
- Consumes: protected `OpsRoute`, `loadDashboard`, `DashboardSnapshot`, and the database RPC names from Task 1.
- Produces: `acknowledgeAlarm(alarmId: string): Promise<void>` and `resolveAlarm(alarmId: string): Promise<void>`; an ops page with greenhouse and time-range filters.

- [x] **Step 1: Add failing tests for filters and alarm actions**

Mock the Supabase RPC client and dashboard query. Verify the default range is 24 hours, selecting another range changes the `sinceIso` passed to `loadDashboard`, changing greenhouse reloads data, and the alarm action for `open` calls `acknowledge_alarm` while `acknowledged` calls `resolve_alarm`. Verify a pending action disables its button; an RPC error is shown without changing the local alarm state; a successful RPC immediately reloads the selected dashboard. Verify the `/demo` alarm list contains no action buttons.

- [x] **Step 2: Run ops tests and confirm they fail before implementation**

Run: `npm --prefix web test -- OpsDashboardPage.test.tsx`

Expected: the ops page, RPC wrappers and action controls are missing.

- [x] **Step 3: Implement RPC wrappers and filter state**

Call `supabase.rpc('acknowledge_alarm', { p_alarm_id: alarmId })` and `supabase.rpc('resolve_alarm', { p_alarm_id: alarmId })`; throw the original Supabase error and do not issue `.update()` against `alarms`. Keep selected greenhouse and range in React state. Offer 6-hour and 24-hour range controls, defaulting to 24 hours.

- [x] **Step 4: Implement ops-only alarm actions and refresh behavior**

Render `确认告警` only for `open` alarms and `处理完成` only for `acknowledged` alarms. Disable the current row action while its RPC is pending, show a row-level failure message on rejection, and reload the selected dashboard on success. Do not render any device or actuator command.

- [x] **Step 5: Verify ops behavior**

Run: `npm --prefix web test -- OpsDashboardPage.test.tsx api.test.ts`

Expected: filters, both RPC calls, error/pending states, immediate refresh and read-only demo mode pass.

---

### Task 7: Run Full Local Acceptance and Document Startup

**Files:**
- Create: `web/playwright.config.ts`
- Create: `web/e2e/dashboard.spec.ts`
- Create: `web/README.md`
- Modify: `web/package.json`

**Interfaces:**
- Consumes: completed web routes, Supabase migrations and pgTAP suite.
- Produces: repeatable local startup, test and build instructions plus browser verification for desktop and mobile.

- [x] **Step 1: Add Playwright coverage for the public route and protected route**

Configure Playwright to start Vite on `http://127.0.0.1:5173` and reuse an existing local server. Test that `/demo` renders the seeded greenhouse, latest metrics, chart, device status and alarms; test that an anonymous visit to `/ops` redirects to `/ops/login`; test at 1440×900 and 390×844 that primary dashboard sections remain visible and `document.documentElement.scrollWidth <= window.innerWidth`. Save one screenshot per viewport with `testInfo.outputPath(...)` and inspect them for clipped labels, overlap and chart sizing.

- [x] **Step 2: Add local setup instructions without embedding credentials**

Document these commands in `web/README.md`:

```bash
npx supabase start
npx supabase db reset --local
cp web/.env.example web/.env.local
npx supabase status -o env
npm --prefix web install
npm --prefix web run dev -- --host 127.0.0.1
```

Tell the developer to copy only local `API_URL` and `ANON_KEY` values from `supabase status -o env` into `web/.env.local`; never copy `SERVICE_ROLE_KEY`. Explain that a local operator account is created through Supabase Studio at `http://127.0.0.1:54323` and allowlisted by UUID in the private schema. Do not add the account password or UUID to Git.

- [x] **Step 3: Run the full test, database and build sequence**

Run: `npx supabase db reset --local`

Run: `npx supabase test db`

Run: `npm --prefix web test`

Run: `npm --prefix web run build`

Use the installed Google Chrome browser for Playwright (this environment has Chrome available; a separate Chromium download is not required).

Run: `npm --prefix web run test:e2e`

Expected: all pgTAP, Vitest, production build and Playwright checks pass. Review browser screenshots at both configured viewport sizes for clipped text, overlapping controls, horizontal overflow and chart rendering.

- [x] **Step 4: Keep external deployment separate**

Do not run `supabase db push --remote`, change hosted Auth settings or publish the site in this local acceptance task. Before a future hosted ops session, review the migration preview, confirm hosted signup is disabled and apply the approved migration only after explicit user authorization.

---

## Spec Coverage Review

- Public `/demo`, read-only data, latest metrics, trend, devices and alarms: Tasks 3 and 5.
- Single-account `/ops/login` and protected `/ops`: Task 4.
- Greenhouse/time filters and ack/resolve interactions: Task 6.
- Demo-only anon access, private allowlist, no direct alarm updates, strict RPC state transitions: Task 1 and Task 6.
- 60-second polling, last updated time, loading/empty/error/stale states: Task 5.
- Desktop-first and mobile layout: Tasks 5 and 7.
- Local-only setup, safe keys, no actuator controls, no remote deployment: Global Constraints and Task 7.
- Tests for RLS, UI state, data conversion, RPC behavior, build and browser viewport: Tasks 1–7.

## References

- [Vite Getting Started](https://vite.dev/guide/)
- [Supabase React Auth Quickstart](https://supabase.com/docs/guides/auth/quickstarts/react)
- [React Router Declarative Routing](https://reactrouter.com/start/declarative/routing)
- [Recharts Examples](https://recharts.github.io/en-US/examples/)
