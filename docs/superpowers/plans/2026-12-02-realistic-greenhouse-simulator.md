# Realistic Greenhouse Simulator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish continuous, bounded greenhouse demo telemetry over the existing Wokwi MQTT contract without periodic extreme spikes.

**Architecture:** Add an opt-in publisher beside the existing Wokwi receiver, reusing its fixed topic and message contract. Generate deterministic diurnal profiles from timestamps so tests can verify bounds and smoothness without connecting to a broker.

**Tech Stack:** Node.js 22, TypeScript, existing `mqtt` dependency, Node test runner through `tsx`.

**Spec:** `docs/superpowers/specs/2026-12-02-ops-greenhouse-simulation-alerts-design.md`

## Global Constraints

- Publish only the four existing metrics to `WOKWI_TOPIC`, at the existing 10-second interval.
- Publisher configuration must require `WOKWI_SIMULATOR_PUBLISHER_ENABLED=true`; default and example configuration stay disabled.
- Keep readings deterministic, bounded, and smooth; do not generate the old five-minute temperature or soil-moisture excursions.
- Do not connect to MQTT or change RackNerd/server state during implementation or tests.

## Review Focus

- Invalid timestamps must fail before generating a message; test invalid `Date` input.
- Local midnight and daylight boundaries must not create jumps; test consecutive 10-second samples across those boundaries.
- Temperature, humidity, soil moisture, and light must remain in their documented demo bounds; test a full 24-hour sample sweep.
- A disconnected broker must not publish or queue stale messages; test with the fake MQTT client.
- A missing or false enable flag must prevent startup; test both values and the exact `true` opt-in.

---

### Task 1: Smooth MQTT publisher

**Files:**
- Create: `services/wokwi-ingest/src/simulatorPublisher.ts`
- Create: `services/wokwi-ingest/src/simulatorPublisher.test.ts`
- Modify: `services/wokwi-ingest/package.json`
- Modify: `services/wokwi-ingest/.env.example`
- Modify: `services/wokwi-ingest/README.md`

**Interfaces:**
- Consumes: `WOKWI_DEVICE_CODE`, `WOKWI_TOPIC`, and `WokwiTelemetry` from `./contracts.js`; `parseWokwiTelemetry` from `./ingest.js`.
- Produces: `createSimulatedTelemetry(now: Date): WokwiTelemetry`, `loadSimulatorPublisherConfig(environment): { intervalMs: 10_000 }`, and `startSimulatorPublisher(config, options): SimulatorPublisherRuntime`.

- [ ] **Step 1: Write failing publisher tests** for deterministic output, the four ordered metric/unit pairs, full-day bounds (temperature 19–28 °C, humidity 58–78%, soil moisture 34–42%, light 0–28,000 lx), smooth 10-second deltas, receiver-contract parsing, explicit enablement, fixed-topic publish, and timer cleanup.
- [ ] **Step 2: Run `npm --prefix services/wokwi-ingest test`** and confirm the new publisher tests fail because the module does not exist.
- [ ] **Step 3: Implement the publisher** with a 24-hour temperature curve centered at 23.5 °C with 3.2 °C amplitude, inverse humidity curve centered at 67% with 5.5% amplitude, slow soil-moisture curve centered at 38% with 3.4% amplitude, daylight half-sine light curve capped at 28,000 lx, and only low-amplitude deterministic drift; preserve the 10-second interval and fixed-topic MQTT lifecycle.
- [ ] **Step 4: Add opt-in run instructions**: include `WOKWI_SIMULATOR_PUBLISHER_ENABLED=false` in the example environment and a `start:simulator` package script using `.env.cloud`; document that it publishes simulated data and is not started by tests or this plan.
- [ ] **Step 5: Run `npm --prefix services/wokwi-ingest test` and `npm --prefix services/wokwi-ingest run build`**; expect both to pass without opening an MQTT connection.
