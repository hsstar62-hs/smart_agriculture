# Cloud Simulated Alerts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add administrator-only, cloud-persisted simulated alert generation, seven-row pagination, and reversible soft deletion to the existing `/ops/alarms` page.

**Architecture:** Keep browser table writes disabled. Add narrowly scoped `SECURITY DEFINER` RPCs guarded by the existing operator-admin helper and demo-greenhouse checks; read alerts through a paginated query, and soft-delete resolved simulated alerts with a five-minute restore window.

**Tech Stack:** Supabase Postgres migrations and pgTAP, existing Supabase JS client, Vue 3, TypeScript, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-02-ops-greenhouse-simulation-alerts-design.md`

## Global Constraints

- Only `private.is_operator_admin()` may generate, soft-delete, or restore simulated alerts, and generation is limited to `greenhouses.is_demo = true`.
- The browser must not receive direct `INSERT`, `UPDATE`, or `DELETE` privilege on `public.alarms`.
- Only resolved alerts with `source = 'simulated'` may be soft-deleted; the restore window is five minutes and restoration is limited to the administrator who deleted the row.
- Default reads exclude soft-deleted alerts; pagination is seven rows, ordered by `opened_at DESC`.
- Add local migrations and tests only; do not run remote SQL, apply migrations remotely, or deploy.

## Review Focus

- Non-admin and anonymous calls must be rejected; cover RPC grants and runtime authorization in pgTAP.
- Admin attempts against non-demo greenhouses must be rejected; cover both SQL fixture types.
- Open, acknowledged, and rule-source alerts must not be deletable; test each prohibited state/source.
- Expired or different-admin undo attempts must fail; test the exact five-minute boundary and deleter check.
- Empty pages, last-page deletion, and filter changes must not leave an invalid page index; test reset and page clamping in Vitest.

---

### Task 1: Restricted alert lifecycle migration

**Files:**
- Create: `supabase/migrations/20261202000000_simulated_alarm_lifecycle.sql`
- Create: `supabase/tests/tomato_simulated_alarm_lifecycle_test.sql`

**Interfaces:**
- Consumes: `private.is_operator_admin()`, `public.greenhouses.is_demo`, current `public.alarms`, and existing warning/critical thresholds (temperature 32/36 °C; soil moisture 35/25%).
- Produces: `public.create_simulated_alarm(uuid) returns uuid`, `public.soft_delete_simulated_alarm(uuid) returns timestamptz`, and `public.restore_simulated_alarm(uuid) returns void`.

- [ ] **Step 1: Write pgTAP assertions** for source/deletion columns, RLS exclusion of deleted rows, no direct table write grants, definer/fixed-search-path RPC properties, function grants, admin-only creation in demo greenhouses, and delete/restore eligibility.
- [ ] **Step 2: Run `npm exec -- supabase test db`** and confirm the new lifecycle assertions fail against the current schema.
- [ ] **Step 3: Implement the migration**: add `source text NOT NULL DEFAULT 'rule'` constrained to `rule|simulated`, plus nullable `deleted_at` and `deleted_by`; update active-read policies; create the three RPCs with fixed search paths and narrowly granted execution.
- [ ] **Step 4: Generate only server-selected air-temperature or soil-moisture warning/critical rows** whose values cross the existing threshold, mark them simulated, and associate a matching simulated sensor device when one exists; never accept client-supplied metric/value/severity fields.
- [ ] **Step 5: Run `npm exec -- supabase test db`** with the local Supabase test stack available; expect all SQL tests to pass. Do not push or apply the migration to the remote project.

### Task 2: Paginated alarm data API

**Files:**
- Modify: `web/src/features/dashboard/types.ts`
- Modify: `web/src/features/dashboard/api.ts`
- Modify: `web/src/features/dashboard/useDashboardVue.ts`
- Modify: `web/src/features/dashboard/api.test.ts`
- Modify: `web/src/test/factories.ts`

**Interfaces:**
- Consumes: lifecycle RPCs from Task 1 and the existing `Alarm` status/severity types; keep the dashboard API independent from UI selector modules.
- Produces: `loadAlarmPage(greenhouseId, { page, status, severity }): Promise<{ rows: Alarm[]; total: number }>`, `createSimulatedAlarm(greenhouseId): Promise<string>`, `softDeleteSimulatedAlarm(alarmId): Promise<string>`, and `restoreSimulatedAlarm(alarmId): Promise<void>`.

- [ ] **Step 1: Add failing API tests** for exact-count range pagination, filters, database errors, the three RPC argument/return contracts, and active-only rows.
- [ ] **Step 2: Run `npm --prefix web test -- src/features/dashboard/api.test.ts`** and confirm the new API assertions fail.
- [ ] **Step 3: Implement the APIs** using `.select('*', { count: 'exact' })`, inline `Alarm` status/severity filter unions, and `.range((page - 1) * 7, page * 7 - 1)`; invalidate dashboard cache after lifecycle writes.
- [ ] **Step 4: Add `includeAlarms` to dashboard-load options/cache metadata** so `AlarmsPage` can continue using the shared greenhouse/device snapshot without redundantly loading its 100-row alarm preview.
- [ ] **Step 5: Run `npm --prefix web test -- src/features/dashboard/api.test.ts` and `npm --prefix web run typecheck`**; expect both to pass.

### Task 3: Alarm management UI and interaction coverage

**Files:**
- Modify: `web/src/features/ops/AlarmsPage.vue`
- Modify: `web/src/features/ops/AlarmsPage.test.ts`
- Modify: `web/src/components/AlarmList.vue`
- Modify: `web/src/components/AlarmList.test.ts`
- Modify: `web/src/features/ops/ops.css`
- Create: `web/e2e/alarms.spec.ts`

**Interfaces:**
- Consumes: Task 2 alarm page/lifecycle APIs; `authServiceKey` and the existing `AuthService.operatorAdminStatus`; existing `AlarmList` action contract.
- Produces: admin/demo-only manual generate action, seven-row filterable page navigation, simulated-resolved-only delete action, and five-minute undo notice.

- [ ] **Step 1: Add failing component tests** for admin/demo gating, one-click server generation, seven rows per page, filter reset, eligible-only deletion, five-minute undo visibility, and preserving acknowledge/resolve actions.
- [ ] **Step 2: Run `npm --prefix web test -- src/features/ops/AlarmsPage.test.ts src/components/AlarmList.test.ts`** and confirm the new assertions fail.
- [ ] **Step 3: Implement the page interactions**: reset page on greenhouse/filter changes, clamp after total changes, reset to page 1 and unfiltered results after generation, refresh after resolve/delete/restore, poll the visible page every 60 seconds, and show one accessible undo notice derived from the server `deleted_at` timestamp.
- [ ] **Step 4: Add Playwright coverage** for admin generation, page navigation, delete/undo, mobile overflow, and non-admin absence of the generation action; mock PostgREST responses and never mutate the live Supabase project.
- [ ] **Step 5: Run focused Vitest, `npm --prefix web test:e2e -- e2e/alarms.spec.ts`, `npm --prefix web run lint`, and `npm --prefix web run build`**; expect no test, lint, type, or build errors.
- [ ] **Step 6: Run the `impeccable` audit/polish check** on the updated alarm page, then inspect desktop and mobile screenshots and fix any spacing, contrast, or overflow issues before completion.
