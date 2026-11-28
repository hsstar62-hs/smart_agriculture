# Greenhouse Workbench UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the tomato greenhouse workbench legible and reliable by sharing one persisted greenhouse model across editing, the 3D scene, and the operations overview.

**Architecture:** Keep the parameterized Three.js greenhouse and local Supabase RPC. Move greenhouse model loading to a shared greenhouse feature API, make the overview derive its plan from that model, and keep telemetry and alarm behavior simulated. Improve save/reload state, device marker affordances, and model-reference labeling without adding a real device connection.

**Tech Stack:** React 19, TypeScript, Three.js, Supabase JS, Vitest, Testing Library, Playwright, Supabase migrations with pgTAP.

**Spec:** `docs/superpowers/specs/2026-11-19-greenhouse-workbench-ux-design.md`

## Global Constraints

- Readings, device online/offline states, and alarms remain simulated; do not connect to STM32, ZigBee, MQTT, or field devices.
- Greenhouse layout writes remain restricted to `VITE_SUPABASE_URL` loopback and the existing `save_demo_greenhouse_layout` RPC/operator guard.
- Do not write to hosted Supabase or weaken RLS/operator checks.
- Device models are reference-only and must be labeled simulated/not connected, not purchased or installed.
- Preserve existing user changes; do not create a commit.

## Review Focus

- Model loading failure or a greenhouse ID change must not show a stale plan for another greenhouse; test loading, error, and ID-change states in `GreenhousePlan.test.tsx`.
- Resizing the greenhouse must not leave stale or out-of-bounds placements; test derived and manually edited placements with `layout.test.ts` and `GreenhouseSpacePage.test.tsx`.
- A hovered marker near the viewport edge must keep its detail readable, and touch/click selection must remain available; test pointer leave, selection, and tooltip bounds in `GreenhouseScene.test.tsx` and Playwright.
- Device model migration must be idempotent and scoped to `YC-TOMATO-01`; test exact device classes and unaffected greenhouses in a pgTAP migration test.
- A permission error must not disclose credentials or imply hosted access; test SQLSTATE `42501` mapping in `greenhouseSpaceApi.test.ts`.

---

### Task 1: Share the greenhouse model with the operations overview

**Files:**
- Create: `web/src/features/greenhouse/api.ts`
- Modify: `web/src/features/ops/greenhouseSpaceApi.ts`
- Modify: `web/src/features/dashboard/GreenhousePlan.tsx`
- Modify: `web/src/features/dashboard/GreenhousePlan.test.tsx`
- Modify: `web/src/features/dashboard/DashboardPage.tsx`
- Test: `web/src/features/greenhouse/api.test.ts`

**Interfaces:**
- Produces: `loadGreenhouseModel(greenhouseId: string): Promise<GreenhouseModel>` exported from `features/greenhouse/api.ts`.
- Consumes: the existing `GreenhouseModel` shape: greenhouse dimensions, ordered zones, devices, sensor channels, and device placements with `zone_code`.
- `GreenhousePlan` receives `greenhouseId: string`, loads the shared model, and derives cross-section bands and placed device points from it. Do not keep static dimension, bed-center, or point arrays.

- [ ] **Step 1: Write failing tests** for the shared model loader query mapping and for `GreenhousePlan` showing persisted dimensions, zones, and point counts from a supplied Supabase fixture.
- [ ] **Step 2: Run** `npm --prefix web test -- greenhouse/api.test.ts GreenhousePlan.test.tsx`; expect failures because the shared loader and dynamic plan are not implemented.
- [ ] **Step 3: Implement** the shared loader and dynamic overview. Keep loading/error states scoped to the selected greenhouse and omit unplaced devices from the map while retaining accurate category counts.
- [ ] **Step 4: Run** `npm --prefix web test -- greenhouse/api.test.ts GreenhousePlan.test.tsx DashboardPage.test.tsx`; expect all tests to pass, including a greenhouse ID change that does not retain the prior plan.

### Task 2: Make layout save, reload, and the workbench viewport dependable

**Files:**
- Modify: `web/src/features/ops/GreenhouseSpacePage.tsx`
- Modify: `web/src/features/ops/greenhouse-space.css`
- Modify: `web/src/features/ops/greenhouseSpaceApi.ts`
- Modify: `web/src/features/ops/GreenhouseSpacePage.test.tsx`
- Modify: `web/src/features/ops/greenhouseSpaceApi.test.ts`
- Modify: `web/e2e/greenhouse-space.spec.ts`

**Interfaces:**
- Consumes: Task 1's `loadGreenhouseModel` shared API.
- On successful save, `GreenhouseSpacePage` reloads the persisted `GreenhouseModel`, replaces the draft baseline, and clears placement overrides. On failure it retains the draft.
- `resetDraft()` restores the most recently loaded/saved model, not the original page-entry model.

- [ ] **Step 1: Write failing tests** for successful save followed by reload, restore-to-latest-save, failed-save draft retention, and SQLSTATE `42501` actionable local authorization feedback.
- [ ] **Step 2: Run** `npm --prefix web test -- GreenhouseSpacePage.test.tsx greenhouseSpaceApi.test.ts`; expect failures around reload and permission feedback.
- [ ] **Step 3: Implement** save/reload state and map only `42501` to concise local operator-allowlist guidance. Preserve the server's stable error code and avoid showing secrets.
- [ ] **Step 4: Add a failing layout assertion** verifying the device list has a bounded scrolling region and does not stretch the scene column.
- [ ] **Step 5: Implement** grid sizing with a stable scene viewport, `min-height: 0`, and independently scrollable device list; keep existing responsive panel navigation.
- [ ] **Step 6: Run** `npm --prefix web test -- GreenhouseSpacePage.test.tsx greenhouseSpaceApi.test.ts` and `npm --prefix web run build`; expect both to pass.
- [ ] **Step 7: Revalidate local database target** (`VITE_SUPABASE_URL` loopback, local stack healthy, exactly one local auth user, and the allowlist either empty or already containing only that user); add that local user only if absent, then verify the exact row. Stop if any other user is present. Do not run any hosted command or database reset.
- [ ] **Step 8: Run** the focused Playwright save/restore scenario against local Supabase; expect saved dimensions to persist after a reload and no external requests.

### Task 3: Improve 3D node recognition and hover details

**Files:**
- Modify: `web/src/features/greenhouse/sceneFactory.ts`
- Modify: `web/src/features/greenhouse/GreenhouseScene.tsx`
- Modify: `web/src/features/greenhouse/sceneFactory.test.ts`
- Modify: `web/src/features/greenhouse/GreenhouseScene.test.tsx`
- Modify: `web/src/features/ops/GreenhouseSpacePage.tsx`
- Modify: `web/src/features/ops/greenhouse-space.css`
- Modify: `web/e2e/greenhouse-space.spec.ts`

**Interfaces:**
- `GreenhouseScene` adds `onDeviceHover(deviceId: string | null, cursor: { x: number; y: number } | null): void` while retaining `onDeviceSelect(deviceId: string)`.
- The scene handle exposes a device hit-test for pointer movement that returns the device ID; tooltip content is derived from the current `GreenhouseModel` and placement, not duplicated inside Three.js.
- Marker shapes differ by sensor, gateway, and actuator. Offline color may accent state but must not erase device type.

- [ ] **Step 1: Write failing tests** for hover hit-test forwarding, pointer leave clearing, distinct marker type metadata, sensor purpose derived from channels, and click/list selection remaining functional.
- [ ] **Step 2: Run** `npm --prefix web test -- greenhouse/sceneFactory.test.ts greenhouse/GreenhouseScene.test.tsx GreenhouseSpacePage.test.tsx`; expect failures for hover and type-specific marker assertions.
- [ ] **Step 3: Implement** hit testing only against device markers, distinct visible marker geometry, and a restrained floating tooltip containing name, purpose, zone, coordinates, and reference model. Reduce roof-film occlusion and improve crop-row/aisle contrast without changing the greenhouse dimensions. Hide the tooltip on pointer leave or camera drag.
- [ ] **Step 4: Run** the focused Vitest tests and `npm --prefix web run build`; expect all to pass.
- [ ] **Step 5: Verify** desktop and mobile hover/selection, scene pixels, orbit controls, layer switches, pointer-leave behavior, and console output in Playwright; expect no layout overflow, blank canvas, or console errors.

### Task 4: Add common simulated device model references

**Files:**
- Modify: `supabase/seed.sql`
- Create: `supabase/migrations/20261119000000_tomato_device_model_references.sql`
- Create: `supabase/tests/tomato_device_model_references_test.sql`
- Modify: `web/src/features/ops/DevicesPage.tsx`
- Modify: `web/src/features/ops/DevicesPage.test.tsx`

**Interfaces:**
- Keep `devices.hardware_model` as the display field; label it `型号参考` and visibly indicate `模拟 / 未接入`.
- Scope SQL updates to greenhouse code `YC-TOMATO-01` and known codes/types; do not change device status or telemetry.
- Use references pinned in the spec: CC2530 coordinator + Ethernet gateway, STM32F103C8T6/SHT30/BH1750FVI canopy node, STM32F103C8T6/SEN0193×2 root node, and generic actuator specifications explicitly marked as estimates.

- [ ] **Step 1: Write failing UI and pgTAP tests** proving reference labels are visible and the migration only changes the tomato demo greenhouse's `hardware_model` values.
- [ ] **Step 2: Run** `npm --prefix web test -- DevicesPage.test.tsx`; expect failure for missing reference-only labeling.
- [ ] **Step 3: Implement** scoped SQL values in seed and additive idempotent migration, plus the explicit `型号参考` and `模拟 / 未接入` presentation in device inventory.
- [ ] **Step 4: Run** `npm --prefix web test -- DevicesPage.test.tsx` and the local pgTAP migration test; expect both to pass and non-target greenhouses to remain unchanged.

## Final Verification

- Run `npm --prefix web test` and `npm --prefix web run build`.
- Run `npm --prefix web run test:e2e -- greenhouse-space.spec.ts` against the local web and Supabase services.
- Inspect desktop and mobile screenshots; confirm scene pixels are nonblank, no giant blank panel, no horizontal overflow, and no browser console errors.
- Confirm git diff contains only this feature's intended changes and no hosted Supabase configuration or credentials.
