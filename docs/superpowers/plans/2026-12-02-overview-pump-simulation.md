# Overview Pump Simulation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show an honest, color-coded simulated pump state on the existing `/ops` overview, derived from valid soil-moisture readings with hysteresis.

**Architecture:** Put the hysteresis rule in a pure dashboard helper and let the overview component hold only the current page-session latch. Render a compact, accessible simulated-status strip near the soil-moisture metric; it never sends device commands.

**Tech Stack:** Vue 3, TypeScript, existing dashboard selectors, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-02-ops-greenhouse-simulation-alerts-design.md`

## Global Constraints

- Pump status uses only a current valid soil-moisture reading and a registered `water_pump` actuator with `status_source = 'simulated'`.
- Below 35% means simulated running; above 40% means simulated standby; 35% through 40% retains the current session state and marks observation.
- The first reading in the hysteresis band defaults to standby with an amber “观察” marker.
- Missing/stale/invalid soil data shows unknown; no simulated pump shows unconfigured; use text and color together.
- This is presentation-only: send no commands, writes, or physical-state claims.

## Review Focus

- Exact thresholds and boundary equality must be stable; test 35%, 40%, below 35%, and above 40%.
- First load in the hysteresis band must default to standby/observation; test it explicitly.
- Missing, invalid, and older-than-two-hour soil readings must not imply a pump state; test each case.
- Missing, inventory-only, or non-water-pump actuators must show unconfigured; test all three cases.
- Greenhouse switching must reset the page-session latch; test the new greenhouse initial band behavior.

---

### Task 1: Pure pump hysteresis model

**Files:**
- Create: `web/src/features/dashboard/pumpSimulation.ts`
- Create: `web/src/features/dashboard/pumpSimulation.test.ts`

**Interfaces:**
- Consumes: `SensorReading` and `Device` from `./types`.
- Produces: `derivePumpSimulationState(soilMoisture: number | null, pumpConfigured: boolean, previous: 'running' | 'standby' | null): { state: 'running' | 'standby' | 'unknown' | 'unconfigured'; observing: boolean }`.

- [ ] **Step 1: Write failing reducer tests** for <35 running, >40 standby, both inclusive band edges retaining the previous state, a first band sample yielding standby/observation, no pump yielding unconfigured, and missing value yielding unknown.
- [ ] **Step 2: Run `npm --prefix web test -- src/features/dashboard/pumpSimulation.test.ts`** and confirm the tests fail because the module does not exist.
- [ ] **Step 3: Implement `derivePumpSimulationState`** as a pure function with the exact thresholds and fallback rules above.
- [ ] **Step 4: Run the focused Vitest file and typecheck**; expect all state-transition cases to pass.

### Task 2: Overview status and visual verification

**Files:**
- Modify: `web/src/features/dashboard/OpsDashboardPage.vue`
- Modify: `web/src/features/dashboard/OpsDashboardPage.test.ts`
- Modify: `web/src/features/dashboard/styles.css`
- Modify: `web/e2e/dashboard.spec.ts`

**Interfaces:**
- Consumes: `derivePumpSimulationState` from Task 1 and the existing `selectLatestReadings` selector.
- Produces: an overview panel labeled “土壤水分联动 · 模拟”, with status text and a state-tone class.

- [ ] **Step 1: Add failing overview tests** for a simulated water-pump actuator; running/standby/observation/unknown/unconfigured text and color classes; greenhouse-session reset; and stale/invalid reading behavior.
- [ ] **Step 2: Run `npm --prefix web test -- src/features/dashboard/OpsDashboardPage.test.ts`** and confirm the new panel expectations fail.
- [ ] **Step 3: Add a page-session latch** reset by greenhouse changes and updated from the newest valid soil reading; treat a soil reading older than two hours as unknown.
- [ ] **Step 4: Add the compact panel** near the metric cards using existing dashboard tokens, forest green for running, amber for observation, and neutral for unknown/unconfigured; include text and an explicit simulation label.
- [ ] **Step 5: Extend Playwright coverage** for desktop/mobile layout, state labels, zero horizontal overflow, and absence of any pump-control request.
- [ ] **Step 6: Run focused Vitest, `npm --prefix web test:e2e -- e2e/dashboard.spec.ts`, `npm --prefix web run lint`, and `npm --prefix web run build`**; inspect screenshots with the `impeccable` audit/polish check and Playwright console checks.
