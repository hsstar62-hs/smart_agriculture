# Local Test Reliability Design

## Goal

Make the existing local verification commands reliable against the current Vue application and an already-running Supabase database without changing application behavior or resetting persisted data.

## Findings

- The full Vitest suite intermittently times out in the login navigation test at the machine's default worker parallelism; the full suite passes with one or two workers.
- The pgTAP migration-reference test uses `\\ir` to read a sibling migration file. Supabase CLI runs database tests in a container where only the test directory is mounted, so the host migration path is unavailable.
- The seed alarm is intentionally mutable during operations. A persistent local database can contain that seeded alarm in `resolved` state, so a seed test must verify the seeded record rather than require its mutable status to remain `open`.

## Design

1. Cap Vitest workers at two in the existing test configuration, preserving all test cases.
2. Treat the device-model pgTAP test as a post-migration database-state test. Remove the out-of-mount migration include and sentinel setup; continue verifying all resulting catalog model references in the greenhouse.
3. Identify the seeded soil-moisture alarm by its stable seed UUID and verify its seed identity/content independent of its current operational status.
4. Run the frontend suite, Supabase database tests, and service tests/builds. Do not reset or mutate the user's local database as part of diagnosis.

## Constraints

- No production UI, API, database schema, MQTT, or telemetry behavior changes.
- No database reset or destructive SQL.
- Keep the existing tests and validate actual persisted state.
