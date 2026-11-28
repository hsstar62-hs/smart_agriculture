# Local Test Reliability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stabilize the existing local verification suite without changing application behavior or resetting local Supabase data.

**Architecture:** Limit Vitest concurrency in its existing configuration and make pgTAP assertions reflect the database state the CLI actually exposes. Keep checks focused on test infrastructure and persisted seed identity.

**Tech Stack:** Vue, Vitest, Supabase CLI, PostgreSQL pgTAP.

**Spec:** `docs/superpowers/specs/2026-11-28-local-test-reliability-design.md`

## Global Constraints

- Do not change production UI, API, database schema, MQTT, or telemetry behavior.
- Do not reset or destructively modify the local Supabase database.
- Preserve test coverage of the provisioned device model references and seeded alarm record.

## Review Focus

- Default Vitest parallelism should not make the login route assertion flaky.
- Supabase pgTAP tests must not depend on files outside the mounted test directory.
- A manually resolved seeded alarm must still satisfy seed identity checks.
- The tests must continue validating actual catalog and database state, not copied SQL text.
- Database tests must run against existing local state without reseeding or deleting data.

---

### Task 1: Stabilize frontend test concurrency

**Files:**
- Modify: `web/vite.config.ts`
- Test: existing frontend suite

**Interfaces:**
- Consumes: current Vitest configuration.
- Produces: full test suite defaults to no more than two workers.

- [x] Set Vitest `maxWorkers` to `2` in the existing `test` configuration.
- [x] Run `npm --prefix web test`.
- [x] Confirm all frontend tests pass without command-line worker overrides.

### Task 2: Make Supabase tests portable and state-aware

**Files:**
- Modify: `supabase/tests/tomato_device_model_references_test.sql`
- Modify: `supabase/tests/tomato_seed_test.sql`

**Interfaces:**
- Consumes: migrations already applied to the local database and rows inserted by `supabase/seed.sql`.
- Produces: pgTAP checks for the actual provisioned device references and stable seed-alarm identity.

- [x] Remove the migration-file include and test-only sentinel rows from the device-model database-state test; keep the existing checks of the resulting demo catalog.
- [x] Replace the seed alarm's `status = 'open'` requirement with a stable seed UUID/content assertion that permits valid operational status transitions.
- [x] Run `npx supabase test db` without resetting the local database.
- [x] Confirm both tests pass against the current local Supabase state.

### Task 3: Verify impacted packages

**Files:**
- No further source changes unless a verification failure reveals a direct issue in these test fixes.

- [x] Run `npm --prefix services/mqtt-bridge test` and build.
- [x] Run `npm --prefix services/wokwi-ingest test` and build.
- [x] Re-run the web test suite and database tests after the final patch.
