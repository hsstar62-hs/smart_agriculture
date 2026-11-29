# Wokwi Demo Alarm Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add occasional bounded MQTT sensor excursions and sync simulated-online device states plus labeled threshold alarms for the demo greenhouse only.

**Architecture:** Keep the existing MQTT payload and telemetry-ingestion RPC. The publisher deterministically selects rare temperature/soil-moisture anomaly windows; the cloud receiver's Supabase repository updates only the `YC-TOMATO-01` demo greenhouse and creates/resolves its own marked alarms. No database schema change.

**Tech Stack:** Node.js 22, TypeScript, MQTT.js, Supabase JS v2, `node:test`.

**Spec:** `docs/superpowers/specs/2026-11-29-wokwi-demo-alarm-design.md`

## Global Constraints

- Preserve the MQTT topic and four-metric wire contract.
- Never update devices outside `YC-TOMATO-01` where `is_demo = true`.
- Persist statuses with `status_source = simulated` and keep alarm labels explicit.
- Do not change auth, migrations/schema, production MQTT bridge, or dashboard logic.

## Review Focus

- Ordinary readings must not create alarms; assert a normal-cycle message yields no anomaly.
- Retry/replayed MQTT deliveries must not create duplicate alerts; assert an existing marked active alert is updated.
- Recovery must only resolve marked simulated alerts; assert an unrelated alert is untouched by filtered repository calls.
- Sensor excursions remain bounded and wire-compatible; assert parser acceptance and all metric bounds.
- Supabase failures must propagate for receiver retry; assert rejected update/insert calls reject repository ingestion.

---

### Task 1: Deterministic bounded telemetry variation

**Files:**
- Modify: `services/wokwi-ingest/src/simulatorPublisher.ts`
- Test: `services/wokwi-ingest/src/simulatorPublisher.test.ts`

**Interfaces:**
- Produces `createSimulatedTelemetry(now: Date): WokwiTelemetry` with periodic normal behavior and one deterministic anomaly mode; the wire contract stays unchanged.

- [x] Add failing tests for a normal sample and deterministic temperature / soil-moisture anomaly windows, including physical bounds and contract parser acceptance.
- [x] Run `npm --prefix services/wokwi-ingest test` and confirm the new anomaly assertions fail for the intended missing behavior.
- [x] Implement deterministic cycle/window selection and modest normal variation without changing topic, payload fields, cadence, or quality.
- [x] Re-run the focused publisher tests and verify they pass.
- [x] Commit Task 1 changes as `feat(simulator): add occasional bounded telemetry excursions`.

### Task 2: Demo-only device status and alert lifecycle

**Files:**
- Modify: `services/wokwi-ingest/src/supabaseIngest.ts`
- Test: `services/wokwi-ingest/src/supabaseIngest.test.ts`

**Interfaces:**
- `createWokwiTelemetryRepository(client).ingest(message): Promise<number>` continues to own the ingestion transaction workflow and returns four accepted readings.
- Supabase client uses its server-only service role; demo greenhouse lookup must constrain code and `is_demo` before any writes.

- [x] Add failing repository tests for simulated-online status sync, one labeled alarm on threshold crossing, no duplicate alarm on replay, resolution on recovery, and write-error propagation.
- [x] Run the focused repository test and confirm expected failures.
- [x] Implement service-role table operations using existing tables, exact demo greenhouse filters, and marked-alarm filters only.
- [x] Re-run repository tests and verify they pass.
- [ ] Commit Task 2 changes as `feat(simulator): sync demo device state and threshold alarms`.

### Task 3: Integration and operational notes

**Files:**
- Modify: `services/wokwi-ingest/README.md`
- Test: `services/wokwi-ingest/src/main.test.ts` (only if new repository workflow needs an ingest-level assertion)

- [ ] Document that the MQTT sensor payload is simulated and that alarm/status side effects are restricted to the demo greenhouse.
- [ ] Run `npm --prefix services/wokwi-ingest test` and `npm --prefix services/wokwi-ingest run build`.
- [ ] Confirm the diff contains no schema migration, credentials, or production-device filters.
- [ ] Commit Task 3 changes as `docs(simulator): explain demo anomaly and alarm behavior`.
