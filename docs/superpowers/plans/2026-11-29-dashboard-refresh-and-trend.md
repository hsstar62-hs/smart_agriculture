# Dashboard Refresh and Trend Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the operations overview show the newest readings promptly, render one readable aggregated trend line, and expose actionable alarm RPC errors.

**Architecture:** Keep Supabase records and simulator output unchanged. Fetch the newest dashboard readings, refresh only the operations overview every 10 seconds (other dashboard consumers retain 60 seconds), load the selected trend window only on initial/selection changes, and incrementally merge a short overlapping tail on subsequent snapshot refreshes. Aggregate chart-only points into five-minute medians while keeping raw sample count and min/max available to the tooltip.

**Tech Stack:** Vue 3, TypeScript, Supabase JS, ECharts, Vitest, Vue Test Utils, Playwright.

**Spec:** User request in the current conversation; preserve backend data and alarm semantics.

## Global Constraints

- Do not change Supabase schemas, RPC contracts, authentication, MQTT, simulator, or raw sensor records.
- Show a single five-minute median trend line; do not interpolate or delete raw readings.
- Keep alarm transitions manual and report the server's actual error message/code.
- Limit edits to dashboard API, polling, trend presentation, alarm error display, and their tests.

## Review Focus

- More than 500 readings in the selected window: dashboard cards must use newest records, not oldest.
- Delayed or duplicate readings around incremental refresh boundaries: merge by reading ID and preserve chronological order.
- Sparse five-minute buckets: retain one point without inventing samples.
- Supabase RPC errors returned as plain objects: show a useful message and code.
- Poll overlap / route unmount: prevent duplicate requests and clean up timers/aborted queries.

---

### Task 1: Latest snapshot readings and faster polling

**Files:** `web/src/features/dashboard/api.ts`, `web/src/features/dashboard/api.test.ts`, `web/src/features/dashboard/useDashboardVue.ts`, `web/src/features/dashboard/useDashboardVue.test.ts`

- [x] Assert dashboard readings query is descending and capped to the newest 500.
- [x] Assert operations polling occurs every 10 seconds, other callers retain 60 seconds, and periodic requests force-refresh cache.
- [x] Implement those behaviors and run the focused tests.

### Task 2: Single aggregated trend line with incremental updates

**Files:** `web/src/features/dashboard/selectors.ts`, `web/src/features/dashboard/selectors.test.ts`, `web/src/features/dashboard/OpsDashboardPage.vue`, `web/src/components/TrendPanel.vue`, `web/src/components/TrendPanel.test.ts`

- [x] Test five-minute median buckets, raw sample count/min/max, invalid-reading exclusion, and sparse buckets.
- [x] Test chart has one plain line with no area fill or animation and tooltip communicates the bucket range.
- [x] Split full-window loading from snapshot-refresh tail loading; merge by ID, trim to selected range, retain chronological order.
- [x] Run focused selector, panel, and page tests.

### Task 3: Actionable alarm failure details

**Files:** `web/src/components/AlarmList.vue`, `web/src/components/AlarmList.test.ts`

- [x] Add a regression test for PostgREST-shaped `{ message, code, details, hint }` errors.
- [x] Display the returned message and code instead of collapsing to the generic fallback.
- [x] Run the focused component test.

### Task 4: Verification

**Files:** no additional changes unless verification finds a defect.

- [x] Run dashboard tests, typecheck, lint, and production build.
- [x] Start the local app and use Playwright at desktop and mobile widths; verify chart and alarm interaction and check console output.
