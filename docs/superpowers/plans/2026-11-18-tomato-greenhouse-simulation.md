# 番茄温室三维空间与模拟运维实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

> **Delivery status:** Implementation and local verification are complete. Changes remain uncommitted in the current worktree; this task did not request or create a Git commit.

**Goal:** Deliver a configurable Three.js greenhouse workbench with database-backed spatial/device data and deterministic simulated telemetry, alarms and offline states.

**Architecture:** PostgreSQL stores greenhouse dimensions, zones, sensor channels and device placements; an operator-only RPC atomically persists validated layout edits on the demo greenhouse. Pure TypeScript layout/simulation modules derive the 3D geometry and stable scenario snapshots; simulation outputs remain in memory and never write to readings, device state, alarms, MQTT or hosted services.

**Tech Stack:** React 19, TypeScript, Supabase/PostgreSQL, Three.js r186, Vitest, pgTAP, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-18-tomato-greenhouse-3d-simulation-design.md`

## Global Constraints

- Preserve the full objective: adjustable 3D greenhouse, database-backed spatial/device model, realistic proposed placements, simulated readings/status/alarms, and simulated-data-only automation.
- Do not connect STM32, ZigBee gateway, physical actuators, field MQTT, or any external MQTT Broker.
- Initial layout is 9m total span, 8.2m clear width, 80m length, 1200mm rear aisle, six 700mm beds, five 500mm inter-bed aisles, 150mm bed height, and 300mm front ventilation reserve.
- Treat unmeasured rear-wall, ridge, front-eave and canopy heights as editable estimates; never label them as field measurements.
- All migrations, seed changes, and database tests target local Supabase only. Never run a hosted push/reset or write to a hosted Supabase project.
- Never put Supabase service-role credentials in browser code or `VITE_*` variables; layout writes must be refused unless the configured Supabase URL is loopback.
- Simulation output is deterministic for the same scenario and supplied simulation time; show an explicit simulation label.
- Use Three.js r186 with OrbitControls; dispose renderer, geometry, materials, listeners and animation loop on unmount.

## Review Focus

- Individually valid dimensions whose combined zones exceed usable width: layout validation and database RPC must reject the entire edit without changing saved state.
- A resized or re-counted bed layout that invalidates prior device positions: generated/edited placements must remain inside their referenced zones or require correction before save.
- Offline timeout and alarm threshold boundaries: simulation results must be stable immediately before, at and after a boundary using an injected clock.
- Re-running the same scenario: readings and alarm identifiers must remain deterministic and not duplicate inside one snapshot.
- WebGL unavailable, narrow mobile viewport, or reduced-motion preference: show an explicit fallback and keep dimension, scenario and device-detail controls usable.

---

### Task 1: Add the Greenhouse Spatial and Device Database Model

**Files:**
- Create: `supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql`
- Create: `supabase/migrations/20261118000001_tomato_cultivation_dimensions.sql`
- Create: `supabase/tests/tomato_greenhouse_spatial_model_test.sql`
- Modify: `supabase/seed.sql`
- Modify: `web/src/features/dashboard/types.ts`

**Interfaces:**
- Adds greenhouse fields `total_span_m`, `usable_width_m`, `length_m`, `bed_count`, `bed_width_m`, `bed_height_m`, `rear_aisle_width_m`, `inter_bed_aisle_width_m`, `front_vent_reserve_width_m`, `rear_wall_height_m`, `front_eave_height_m`, `ridge_height_m`, `crop_canopy_height_m`, `plant_rows_per_bed`, `plant_row_spacing_m`, `plant_spacing_m`, `geometry_is_estimate`, and `updated_at`.
- Creates `greenhouse_zones(id, greenhouse_id, code, name, zone_type, x_start_m, y_start_m, length_m, width_m, height_m, display_order, is_estimate)` with same-greenhouse dimensions/fit checks.
- Extends `devices.device_type` with `actuator` and adds `actuator_type` constrained to `irrigation_valve | water_pump | vent_drive | circulation_fan` only for actuator rows.
- Creates `device_placements(device_id, greenhouse_id, zone_id, x_m, y_m, z_m, height_reference, position_source, placement_status, location_note)` and `device_sensor_channels(id, device_id, channel_code, metric, unit, offset_x_m, offset_y_m, offset_z_m, height_reference)`.
- Produces `public.save_demo_greenhouse_layout(p_greenhouse_id uuid, p_layout jsonb) returns void`, where `p_layout` has exactly `{ geometry: GreenhouseGeometryInput, zones: GreenhouseZoneInput[], placements: DevicePlacementInput[] }`; zone rows upsert by `code`, placements upsert by `device_id`. The RPC is operator-only and demo-greenhouse-only, validates all geometry and same-greenhouse zone/device relationships, and saves the whole layout atomically.
- `web/src/features/dashboard/types.ts` exports `GreenhouseZone`, `DeviceSensorChannel`, `DevicePlacement`, and updated `Greenhouse`/`Device` types for consumers.

- [x] **Step 1: Add pgTAP coverage first**

Assert the 9m/8.2m/80m demo geometry, six beds and five aisles fit with the rear aisle and front reserve; all zones are within the greenhouse; sensor channels have valid metric/unit pairs; actuator categories accept only the four specified types and only actuator rows; placements reference a zone/device from the same greenhouse; invalid combined dimensions roll back atomically; anon cannot write; an allowlisted local operator can update the demo model.

- [x] **Step 2: Run the database tests to verify RED**

Run: `npm exec -- supabase test db`

Expected: the new model/constraints/RPC assertions fail because the migration is not present.

- [x] **Step 3: Implement the additive local migration and deterministic demo seed**

Keep `greenhouses.is_demo` and existing RLS behavior. Set demo defaults to total span 9m, usable width 8.2m, length 80m, rear wall 3.0m, front eave 1.5m, ridge 5.3m, canopy 1.8m, two plant rows per bed, 0.4m row spacing and 0.3m in-row plant spacing; every vertical value is an editable estimate. Add zones for the rear aisle, six beds, five between-bed workways, the 300mm front vent reserve and a marked service area. Seed 3 west/middle/east canopy nodes with temperature/humidity/light channels, 12 root-zone nodes (two positions per bed near 20m and 60m, each with shallow/deep channels), 6 bed irrigation valves, a service-area pump, 2 front vent drives and 6 estimated circulation fans along the 80m span. The 31 device placements use `position_source='auto'` and `placement_status='proposed'`; devices are explicitly marked as simulated inventory, not hardware. Use the existing secure operator predicate for the RPC; refuse writes for non-demo greenhouses.

- [x] **Step 4: Run the database tests and refresh generated application types**

Apply pending migrations without resetting existing local data, then test: `npm exec -- supabase migration up --local`, `npm exec -- supabase test db`, and `npm --prefix web test -- src/features/dashboard/api.test.ts`.

Expected: all spatial constraints, RLS, fixture counts, units, layout rollback and current dashboard type/API tests pass. Do not run `db reset` against the user's existing local database.

- [x] **Step 5: Verify migration, fixture, tests and types**

  Implementation uses two additive local migrations: `20261118000000_tomato_greenhouse_spatial_model.sql` and `20261118000001_tomato_cultivation_dimensions.sql`. The second adds independently editable cultivation controls (bed count/width/height and aisle/reserve widths) and extends the atomic RPC contract. Local migration and database tests have run. Git commits are intentionally deferred; none were created.

### Task 2: Build Pure Layout Validation and Deterministic Simulation

**Files:**
- Create: `web/src/features/greenhouse/types.ts`
- Create: `web/src/features/greenhouse/layout.ts`
- Create: `web/src/features/greenhouse/layout.test.ts`
- Create: `web/src/features/greenhouse/simulation.ts`
- Create: `web/src/features/greenhouse/simulation.test.ts`

**Interfaces:**
- `GreenhouseModel` is `{ greenhouse: Greenhouse; zones: GreenhouseZone[]; devices: Device[]; sensorChannels: DeviceSensorChannel[]; placements: DevicePlacement[] }`.
- `GreenhouseGeometryInput` is `Pick<Greenhouse, 'total_span_m' | 'usable_width_m' | 'length_m' | 'bed_count' | 'bed_width_m' | 'bed_height_m' | 'rear_aisle_width_m' | 'inter_bed_aisle_width_m' | 'front_vent_reserve_width_m' | 'rear_wall_height_m' | 'front_eave_height_m' | 'ridge_height_m' | 'crop_canopy_height_m' | 'plant_rows_per_bed' | 'plant_row_spacing_m' | 'plant_spacing_m' | 'geometry_is_estimate'>`.
- `GreenhouseZoneInput` is `Omit<GreenhouseZone, 'id' | 'greenhouse_id'>`; `DevicePlacementInput` is `Omit<DevicePlacement, 'greenhouse_id'>`.
- `GreenhouseLayoutInput` is `{ geometry: GreenhouseGeometryInput; zones: GreenhouseZoneInput[]; placements: DevicePlacementInput[] }` and matches the RPC's top-level JSON keys exactly.
- `validateGreenhouseLayout(input: GreenhouseLayoutInput): LayoutIssue[]` returns `{ field: string; code: string; message: string }[]` for geometry, fit and placement errors without mutating input.
- `deriveDefaultDevicePlacements(input: GreenhouseLayoutInput, devices: Device[], existing: DevicePlacement[]): DevicePlacement[]` recalculates only rows with `position_source='auto'` and preserves `manual` positions for validation.
- `SimulationScenario` is `'normal' | 'high_temperature' | 'low_soil_moisture' | 'device_offline'`.
- `SimulationConfig` is `{ offlineAfterMinutes: number; temperatureWarningC: number; temperatureCriticalC: number; soilMoistureWarningPercent: number; soilMoistureCriticalPercent: number }`; defaults are explicitly labeled demo thresholds, not agronomic recommendations.
- `validateSimulationConfig(config: SimulationConfig): SimulationConfigIssue[]` returns field/code/message issues when values are non-finite/non-positive, temperature critical is not above warning, or soil-moisture critical is not below warning.
- `SimulatedActuatorState` is `{ device_id: string; state: 'off' | 'on' | 'auto'; simulated_at: string; source: 'simulated' }`; any state shown is a scenario illustration, not a command or physical result.
- `buildSimulationSnapshot(model: GreenhouseModel, scenario: SimulationScenario, simulatedAt: Date, config: SimulationConfig): SimulatedSnapshot` returns `{ source: 'simulated'; scenario: SimulationScenario; simulatedAt: string; readings: SensorReading[]; devices: Device[]; alarms: Alarm[]; actuatorStates: SimulatedActuatorState[] }` deterministically and has no Supabase dependency.
- `transitionSimulatedAlarm(snapshot: SimulatedSnapshot, alarmId: string, action: 'acknowledge' | 'resolve', actor: string): SimulatedSnapshot` enforces open → acknowledged → resolved transitions and returns a new value.

- [x] **Step 1: Write layout tests for the accepted initial geometry and failure classes**

Assert the initial zone total is exactly 8.2m; valid changes to length/width/bed count derive new zones; negative, zero, non-finite, incompatible height, overfull width and point-outside-zone inputs return stable issue codes; inputs are not mutated.

- [x] **Step 2: Run the layout tests to verify RED**

Run: `npm --prefix web test -- src/features/greenhouse/layout.test.ts`

Expected: the test runner reports the layout module is missing.

- [x] **Step 3: Implement the pure layout model**

Use meters and the spec's X/Y/Z convention. A zone's X extent is `[x_start_m, x_start_m + length_m]`; its Y extent is `[y_start_m, y_start_m + width_m]`. Derive bed centers and workways from geometry; keep the 9m total span distinct from 8.2m usable width. Return validation errors instead of silently shrinking, moving or dropping a zone or device.

- [x] **Step 4: Write deterministic simulation tests, then implement the engine**

Assert identical scenario/time/model/config inputs produce equal normalized readings/status/alarms/actuator states and stable IDs; high temperature and low soil moisture create deterministic alarms; offline time immediately before/at/after the configured threshold behaves correctly; invalid/contradictory config returns field issues; simulated actuators only show illustrative states; no duplicate alarm ID appears; and only legal alarm transitions succeed. Inject time, model and config rather than reading `Date.now()` or Supabase inside the engine.

- [x] **Step 5: Run all greenhouse domain tests**

  Layout and simulation suites currently contain 16 passing deterministic tests. As with Task 1, commits are deferred until feature integration and review.

Run: `npm --prefix web test -- src/features/greenhouse/layout.test.ts src/features/greenhouse/simulation.test.ts`

### Task 3: Add the Three.js Greenhouse Scene

**Files:**
- Modify: `web/package.json`, `web/package-lock.json`
- Create: `web/src/features/greenhouse/GreenhouseScene.tsx`
- Create: `web/src/features/greenhouse/sceneFactory.ts`
- Create: `web/src/features/greenhouse/GreenhouseScene.test.tsx`
- Create: `web/src/features/greenhouse/sceneFactory.test.ts`

**Interfaces:**
- `createGreenhouseScene(model: GreenhouseModel, options: SceneOptions): GreenhouseSceneHandle` builds an inspectable greenhouse scene and returns `scene`, `camera`, `renderer`, `controls`, `updateModel(model)`, `setVisibleLayers(layers)`, and `dispose()`.
- `GreenhouseScene` accepts `{ model, visibleLayers, selectedDeviceId, onDeviceSelect, reducedDetail }` and renders a responsive labeled canvas or a textual WebGL-unavailable fallback.

- [x] **Step 1: Add tests for scene composition and lifecycle**

Mock WebGL/OrbitControls in component tests; assert scene geometry is built for the rear wall, curved south roof, beds/workways, plant rows and device markers; selected marker invokes the correct callback; fallback displays if renderer creation fails; `dispose()` stops rendering and removes listeners.

- [x] **Step 2: Run tests to verify RED, then add Three.js r186**

Run: `npm --prefix web test -- src/features/greenhouse/sceneFactory.test.ts src/features/greenhouse/GreenhouseScene.test.tsx`

Expected: imports are unresolved before implementation. Install `three@^0.186.0` in `web` and update the lockfile.

- [x] **Step 3: Implement procedural scene creation and cleanup**

Build the structure from config rather than a static GLTF. Use instanced/simple geometry for tomato rows and device markers; configure OrbitControls with damping and a constrained initial oblique view. Use ResizeObserver for container changes and a bounded pixel ratio for mobile. Ensure `updateModel` replaces/disposes only owned geometry and `dispose()` releases the complete renderer lifecycle.

- [x] **Step 4: Verify targeted tests and production build**

Run: `npm --prefix web test -- src/features/greenhouse/sceneFactory.test.ts src/features/greenhouse/GreenhouseScene.test.tsx` and `npm --prefix web run build`.

### Task 4: Integrate the Editable Greenhouse Workbench

**Files:**
- Create: `web/src/features/ops/greenhouseSpaceApi.ts`
- Create: `web/src/features/ops/greenhouseSpaceApi.test.ts`
- Create: `web/src/features/ops/GreenhouseSpacePage.tsx`
- Create: `web/src/features/ops/GreenhouseSpacePage.test.tsx`
- Create: `web/e2e/greenhouse-space.spec.ts`
- Modify: `web/playwright.config.ts`
- Modify: `web/package.json`, `web/package-lock.json`
- Modify: `web/src/app/router.tsx`
- Modify: `web/src/features/ops/OpsLayout.tsx`
- Create: `web/src/features/ops/greenhouse-space.css`

**Interfaces:**
- `loadGreenhouseModel(greenhouseId: string): Promise<GreenhouseModel>` loads the greenhouse geometry, ordered zones, devices, capabilities and placements.
- `saveGreenhouseLayout(greenhouseId: string, input: GreenhouseLayoutInput): Promise<void>` rejects non-loopback Supabase URLs, validates before calling `save_demo_greenhouse_layout`, and propagates safe field errors.
- `/ops/greenhouse` renders the saved database layout, the Three.js scene, dimension/layout editor and point details; simulation controls are added in Task 5.

- [x] **Step 1: Write API tests using mocked Supabase responses**

Assert the loader maps all model tables into the exact domain shape; save sends one atomic RPC with the expected geometry/zones/placements; invalid input makes zero Supabase calls; non-loopback URL refuses all writes.

- [x] **Step 2: Run the API tests to verify RED**

Run: `npm --prefix web test -- src/features/ops/greenhouseSpaceApi.test.ts`

Expected: the API module is missing.

- [x] **Step 3: Implement the loader and saver**

Implement the loader and atomic RPC call; reject non-loopback Supabase URL using the configured URL and never log environment values.

- [x] **Step 4: Design the page and add failing UI/browser tests**

Invoke `frontend-design` and present 4-6 exact color tokens, type hierarchy and ASCII desktop/mobile layout sketch; wait for approval before writing UI. Then add component assertions and a Playwright spec with inline API fixtures for dimensions, invalid-layout rejection, save request, reset, layer filtering, point details, canvas pixel content, orbit control, responsive overflow and console errors. Configure Playwright's Vite server with loopback Supabase URL and test anon key; intercept every Supabase endpoint and abort other network access.

- [x] **Step 5: Run new component and Playwright tests to verify RED**

Run: `npm --prefix web test -- src/features/ops/greenhouseSpaceApi.test.ts src/features/ops/GreenhouseSpacePage.test.tsx` and `npm --prefix web run test:e2e -- greenhouse-space.spec.ts`.

Expected: loader tests pass; route/editor/browser assertions fail because the page is not wired yet. The test runner must make no real Supabase/MQTT requests.

- [x] **Step 6: Implement route and editor, then verify**

Add a `温室空间` navigation entry under the existing `OpsRoute`. Use numeric inputs for structure, cultivation and point coordinates; provide preview, save, reset-to-estimate and unsaved-change handling. Show estimate/proposed/simulated states visibly. Selecting a scene marker selects its point detail; layer controls filter devices. Place the Three.js work area in an unframed responsive workspace with a compact tool rail.

Run: `npm --prefix web test -- src/features/ops/greenhouseSpaceApi.test.ts src/features/ops/GreenhouseSpacePage.test.tsx`, `npm --prefix web run build`, and `npm --prefix web run test:e2e -- greenhouse-space.spec.ts`.

### Task 5: Connect Simulation Scenarios to the Workbench

**Files:**
- Modify: `web/src/features/ops/GreenhouseSpacePage.tsx`
- Modify: `web/src/features/ops/GreenhouseSpacePage.test.tsx`
- Modify: `web/e2e/greenhouse-space.spec.ts`
- Simulation controls and assertions are implemented directly in `GreenhouseSpacePage.tsx` and its page/browser tests; a separate control component was not needed.

**Interfaces:**
- The page owns `{ scenario: SimulationScenario, simulatedAt: Date, snapshot: SimulatedSnapshot }`; selecting a scenario rebuilds from `buildSimulationSnapshot`, and alarm actions use `transitionSimulatedAlarm` only.
- Simulation output is in-memory and labeled; it does not write readings, device states or alarms to Supabase, MQTT, or any service.

- [x] **Step 1: Add scenario-control tests and the failing browser scenario assertion**

Assert the normal, high-temperature, low-soil-moisture and device-offline choices; changing scenario updates summary metrics, map marker states and alarm list; acknowledgement is only available for open alarms and resolution only for acknowledged alarms; identical fixed time/model/config render the same IDs. Assert invalid threshold order is rejected. Extend Playwright to switch to `device_offline` and assert the expected offline marker and simulated alarm.

- [x] **Step 2: Run tests to verify RED**

Run: `npm --prefix web test -- src/features/ops/SimulationScenarioControl.test.tsx`

Expected: the control module is missing and page/browser scenario assertions fail.

- [x] **Step 3: Implement and connect in-memory scenarios**

Display the selected scenario and simulated time, derive device online/offline state from simulated last-seen timestamps, color device markers and show deterministic alarm details. Add numeric demo-threshold controls for temperature warning/critical, soil-moisture warning/critical and offline timeout; invalid or contradictory thresholds cannot be applied. Keep stored layout data separate from simulated operational state. Any displayed actuator state is illustrative only and does not issue a command.

- [x] **Step 4: Run all simulation/domain/page tests**

Run: `npm --prefix web test -- src/features/greenhouse src/features/ops/GreenhouseSpacePage.test.tsx src/features/ops/SimulationScenarioControl.test.tsx` and `npm --prefix web run test:e2e -- greenhouse-space.spec.ts`.

### Task 6: Verify the Full Local Experience and Document It

**Files:**
- Modify: `README.md`
- Modify: `web/README.md`

**Interfaces:**
- Playwright uses a loopback test URL, non-secret test anon key and intercepted API fixtures; it makes no real Supabase or MQTT request.
- Documentation gives local-only migration, run, login and verification commands and explains that all displayed field/device state is simulated.

- [x] **Step 1: Document the local-only workflow and simulation boundaries**

Update the root and web READMEs with additive local migration commands, workbench route, layout-save loopback restriction, fixed estimates, deterministic scenario selection and warning that simulation outputs are not physical readings. Do not document `db reset` as a routine upgrade command.

- [x] **Step 2: Run the full verification set**

Run: `npm --prefix web test`, `npm --prefix web run build`, `npm --prefix web run test:e2e -- greenhouse-space.spec.ts`, and `npm exec -- supabase test db` against the running local Supabase instance only. Apply pending local migrations with `npm exec -- supabase migration up --local`; never reset existing local data.

Expected: all unit/component tests, build, desktop/mobile browser assertions and local pgTAP tests pass; no live device/MQTT/cloud project is used.

- [x] **Step 3: Keep the verified changes in the current worktree**

No Git commit was created. The implementation, documentation and automated test results are available in the current working tree for review.
