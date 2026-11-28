# Greenhouse Persisted Simulation Implementation Plan

> **For agentic workers:** Use the current-session implementer and follow each task's RED → GREEN checks. Do not stage or commit files: this shared checkout contains pre-existing user changes.

**Goal:** Persist validated greenhouse edits and explicitly uploaded simulated telemetry locally so overview metrics, device state, and recent report times remain consistent after navigation or refresh.

**Architecture:** Keep geometry in the current greenhouse/zone/placement tables and keep telemetry in `sensor_readings`. Add an operator-checked atomic RPC that replaces only this demo greenhouse's `simulated` readings and writes source-tagged simulated device presence. The existing overview query then presents all four metrics without a parallel simulation store.

**Tech Stack:** Supabase PostgreSQL/pgTAP, TypeScript, React, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-19-greenhouse-persisted-simulation-design.md`

## Global Constraints

- Only local loopback Supabase may receive simulation writes.
- A write requires an authenticated operator and an `is_demo` greenhouse.
- Replace only `ingest_source='simulated'` rows for devices in the selected demo greenhouse; preserve `seed`, `mqtt`, and other greenhouses.
- Never present simulated device presence as a physical hardware connection.
- Preserve current greenhouse layout limits and the existing 4 metrics: `air_temperature`, `air_humidity`, `soil_moisture`, `light_intensity`.
- Do not stage or commit pre-existing or new changes in this shared, dirty checkout.

## Review Focus

- A failed/unauthorized RPC must roll back deletes and inserts; assert all previous data remains.
- A replacement for one demo greenhouse must not delete seed/MQTT rows, another greenhouse's simulated rows, or unrelated devices.
- Stale MQTT packets must not overwrite a newer simulated device state; verify source and timestamp guards.
- An offline simulation must update only the devices marked offline and keep their simulated last-seen timestamp truthful.
- Missing metrics or readings outside the selected time range must remain visibly empty/stale rather than borrowing an unrelated greenhouse value.

## File Map

- Create `supabase/migrations/20261119000001_tomato_simulated_telemetry.sql`: source columns, MQTT source-preserving updates, validation and atomic replacement RPC.
- Create `supabase/tests/tomato_simulated_telemetry_test.sql`: replacement isolation, authorization, validation, and device source tests.
- Modify `supabase/seed.sql`: seed device states as `inventory`.
- Modify `web/src/features/dashboard/types.ts` and `web/src/test/factories.ts`: source enums and typed fields.
- Create `web/src/features/greenhouse/simulationApi.ts` and its test: loopback-only API envelope and RPC behavior.
- Modify `web/src/features/ops/GreenhouseSpacePage.tsx` and its test: upload action, status feedback, and persisted read-back verification.
- Modify `web/src/components/MetricGrid.tsx`, `DeviceTable.tsx`, `web/src/features/ops/DevicesPage.tsx`, and `web/src/features/dashboard/DashboardPage.tsx`: source-aware readings/statuses and latest report display.
- Modify related component and Playwright tests, especially `web/e2e/greenhouse-space.spec.ts` and `web/e2e/dashboard.spec.ts`.

### Task 1: Add the Database Replacement Contract

**Interfaces:** `replace_demo_simulated_telemetry(p_greenhouse_id uuid, p_snapshot jsonb) returns integer`; payload contains one scenario timestamp, readings `{device_id, metric, value, unit, recorded_at, received_at, quality}`, and device states `{device_id, status, last_seen_at}`.

- [ ] Add pgTAP cases for inserting a valid full-metric batch, replacing the previous simulated batch atomically, preserving seed/MQTT and other-greenhouse rows, updating device status source, and rejecting non-operators/invalid references.
- [ ] Run `docker exec -i supabase_db_supabase psql -v ON_ERROR_STOP=1 -U postgres -d postgres` with the test SQL before the migration; confirm it fails because the new contract is absent.
- [ ] Add the migration: `ingest_source` accepts `simulated`; devices gain `status_source` (`inventory`, `mqtt`, `simulated`); seed defaults inventory; newer MQTT reports set source `mqtt`; the operator-only RPC validates then deletes/inserts/updates within one transaction.
- [ ] Apply the migration to the local Supabase container only and rerun the pgTAP file; confirm every assertion passes.

### Task 2: Add a Typed Local Simulation API

**Files:** Create `web/src/features/greenhouse/simulationApi.ts` and `simulationApi.test.ts`; modify `web/src/features/dashboard/types.ts` and `web/src/test/factories.ts`.

**Interface:** `saveSimulatedSnapshot(greenhouseId: string, snapshot: SimulatedSnapshot): Promise<number>` maps only database fields and invokes the replacement RPC.

- [ ] Test a loopback-only RPC call with current readings/device states, simulated source columns, RPC errors, and a remote URL rejection before any network call.
- [ ] Run the new API tests and confirm the missing module/import or missing behavior fails.
- [ ] Add `simulated` to the reading source type and add `Device.status_source`; implement payload mapping and loopback guard.
- [ ] Run the API, type-check, and dashboard factory tests.

### Task 3: Make Upload and Layout Read-Back Explicit

**Files:** Modify `GreenhouseSpacePage.tsx`, `GreenhouseSpacePage.test.tsx`, and `web/e2e/greenhouse-space.spec.ts`.

- [ ] Test an explicit upload action: it calls the API with the selected scenario and a fresh timestamp, disables during upload, reports success/error, and does not run when only switching scenarios.
- [ ] Test that spatial save compares the reloaded geometry/zones/placements with the submitted layout and reports a mismatch as unverified rather than success.
- [ ] Run those tests and confirm they fail before implementation.
- [ ] Add the upload action and concise source/last-upload status using current greenhouse controls; verify the saved model after RPC read-back before reporting success.
- [ ] Extend browser coverage so a saved bed count/point coordinate remains after reload and appears in the overview's database-backed map; assert upload replaces simulated rows through the intercepted RPC and sends no MQTT/external requests.
- [ ] Run the space page tests and focused Playwright spec.

### Task 4: Surface All Current Metrics and Source-Aware Device Presence

**Files:** Modify `MetricGrid.tsx`, `DeviceTable.tsx`, `DevicesPage.tsx`, `DashboardPage.tsx`, and related tests.

- [ ] Add failing assertions that all four metric cards render a current simulated value/source, devices report simulated online/offline state and latest report time, and inventory-only maintenance records display as not connected rather than active maintenance.
- [ ] Run those focused tests to confirm RED.
- [ ] Render `simulated` telemetry as 模拟数据; render status according to `status_source` (`模拟在线/离线`, MQTT online/offline, or 未接入); exclude inventory records from maintenance counts and expose an unconnected count.
- [ ] Verify all four metrics, stale/empty states, status filters, source labels, and last-seen times in unit/component tests.

### Task 5: Local End-to-End Verification

- [ ] Run `npm --prefix web test` and `npm --prefix web run build`.
- [ ] Run `npm --prefix web run test:e2e -- greenhouse-space.spec.ts dashboard.spec.ts`; verify desktop/mobile layout, no horizontal overflow, no console/page errors, and no MQTT or remote requests.
- [ ] Read local database counts and confirm only simulated demo rows were replaced, every core metric has a current simulated reading, and seed/MQTT counts are unchanged.
- [ ] Leave Supabase schema/data changes local; report any operator-account mismatch without changing the allowlist.
