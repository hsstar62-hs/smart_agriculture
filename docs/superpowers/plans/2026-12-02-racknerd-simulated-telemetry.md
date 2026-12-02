# RackNerd Simulated Telemetry Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run a persistent simulator and MQTT-to-Supabase receiver on RackNerd so simulated readings continue updating the existing operations website while the user's computer is off.

**Architecture:** A RackNerd publisher generates four deterministic metrics every 10 seconds and publishes them to the fixed HiveMQ demo topic. A separate receiver validates messages and calls the existing restricted Supabase RPC; the existing website continues its 60-second Supabase polling. Only `SIM-ESP32-01` may be affected, and the public broker remains demo-only.

**Tech Stack:** Node.js 24 LTS (package engine floor is Node.js 22), TypeScript, MQTT.js, Supabase JavaScript client, PostgreSQL/Supabase SQL Editor, systemd, SSH, Ubuntu 24.04.

**Spec:** `docs/superpowers/specs/2026-12-02-racknerd-simulated-telemetry-design.md`

## Global Constraints

- RackNerd currently runs Ubuntu 24.04 with about 1 GiB RAM; build TypeScript locally and keep server work limited to the runtime, production dependencies, and two services.
- The publisher emits four metrics every 10 seconds to the fixed HiveMQ topic using MQTT/TCP 1883; the receiver writes only through `ingest_wokwi_simulated_telemetry` over HTTPS 443.
- All readings and simulated status remain scoped to `SIM-ESP32-01` and `ingest_source = 'simulated'` in the demo greenhouse.
- HiveMQ is a shared, unauthenticated demo broker; never send real readings, credentials, or personal data through it.
- Stop the local Wokwi publisher before enabling the RackNerd publisher.
- Keep the Supabase server key only in `/etc/tomato-wokwi-ingest/cloud.env`, owner `root:tomato-iot`, mode `0640`; never expose it in Git, browser assets, command arguments, logs, screenshots, or chat.
- Before installing or starting services, read-only verify remote migrations `20261127000000`, `20261127000001`, `20261128000000`, the restricted RPC, and the 10-day simulated-data cleanup job; stop if anything is unavailable or missing.
- Do not run `supabase db push`, `supabase migration repair`, or remote SQL migrations without separate explicit confirmation.
- Do not modify or restart `canopyos-web.service`, `cloudflared.service`, sing-box, DNS, Tunnel, `443`, firewall/NAT/routing, or any existing web files; add no inbound port or public DNS record.
- Preserve all pre-existing dirty worktree changes; use an isolated worktree for implementation and stage only task-owned files.
- Do not import the later `supabaseIngest.ts` expansion from `codex/ecs-simulated-publisher`; it updates every device in the demo greenhouse. Retain the current RPC-only repository implementation and verify the RPC itself targets only `SIM-ESP32-01`.

---

### Task 1: Add the Persistent Simulator Publisher

**Files:**
- Create: `services/wokwi-ingest/src/simulatorPublisher.test.ts`
- Create: `services/wokwi-ingest/src/simulatorPublisher.ts`
- Modify: `services/wokwi-ingest/package.json`
- Test: `services/wokwi-ingest/src/simulatorPublisher.test.ts`

**Interfaces:**
- Consumes: `WOKWI_DEVICE_CODE`, `WOKWI_TOPIC`, and `WokwiTelemetry` from `src/contracts.ts`; `parseWokwiTelemetry` from `src/ingest.ts`; existing `mqtt` dependency.
- Produces: `createSimulatedTelemetry(now: Date): WokwiTelemetry`, `loadSimulatorPublisherConfig(environment): { intervalMs: 10000 }`, `startSimulatorPublisher(config, options)`, and a `start:simulator` package script invoking `dist/src/simulatorPublisher.js`.

- [ ] **Step 1: Add publisher tests first.** Use the tested publisher contract from commit `a26d951` as reference, but add only the publisher test file to the isolated worktree. Keep assertions for deterministic valid values, the four expected metric/unit pairs, fixed topic, no retained message, 10-second cadence, explicit enable flag, and clean shutdown.

```bash
git show a26d951:services/wokwi-ingest/src/simulatorPublisher.test.ts
```

- [ ] **Step 2: Run the service tests and confirm the new test fails because the publisher module does not exist yet.**

Run: `npm --prefix services/wokwi-ingest test`
Expected: existing tests pass and the new publisher test fails with a missing `simulatorPublisher.js` module.

- [ ] **Step 3: Implement only the publisher module from the tested contract.** Generate deterministic, bounded values; set `schema_version: 1`; use the existing device code/topic; publish QoS 0 with `retain: false`; do not start publishing unless `WOKWI_SIMULATOR_PUBLISHER_ENABLED` is exactly `true`; omit payloads from logs.

- [ ] **Step 4: Add the package script without changing dependencies.** Add `"start:simulator": "node dist/src/simulatorPublisher.js"` to `services/wokwi-ingest/package.json`; do not change `package-lock.json` because package scripts are not represented there.

- [ ] **Step 5: Run focused and complete service tests, then build.**

Run: `npm --prefix services/wokwi-ingest test`
Expected: all service tests pass, including simulator contract and shutdown tests.

Run: `npm --prefix services/wokwi-ingest run build`
Expected: TypeScript compiles into `services/wokwi-ingest/dist` with no errors.

- [ ] **Step 6: Commit the publisher-only change.**

```bash
git add services/wokwi-ingest/src/simulatorPublisher.ts services/wokwi-ingest/src/simulatorPublisher.test.ts services/wokwi-ingest/package.json
git commit -m "feat: add persistent simulated telemetry publisher"
```

### Task 2: Add RackNerd-Scoped systemd Units and Runbook

**Files:**
- Create: `deploy/systemd/tomato-wokwi-ingest.service`
- Create: `deploy/systemd/tomato-wokwi-simulator.service`
- Create: `docs/deployment/racknerd-simulated-telemetry.md`
- Modify: `services/wokwi-ingest/README.md`

**Interfaces:**
- Both units run as `tomato-iot:tomato-iot`, read code from `/opt/tomato-wokwi/current/services/wokwi-ingest`, use `/opt/tomato-wokwi/runtime/bin/node`, bind no port, and use systemd hardening (`NoNewPrivileges`, `PrivateTmp`, `ProtectSystem=strict`, `ProtectHome`, restricted address families, `UMask=0077`).
- The receiver reads `EnvironmentFile=/etc/tomato-wokwi-ingest/cloud.env`; the publisher has only `WOKWI_SIMULATOR_PUBLISHER_ENABLED=true` and no Supabase key.
- The simulator unit starts after and wants the receiver unit. Rollout still explicitly starts and verifies the receiver first.

- [ ] **Step 1: Create the receiver unit with the dedicated RackNerd paths and account.** Start from the existing hardened unit in `a26d951`, replacing `/opt/smart-agriculture` with `/opt/tomato-wokwi/current`; keep `EnvironmentFile=/etc/tomato-wokwi-ingest/cloud.env` and the absolute Node runtime path.

```bash
git show a26d951:deploy/systemd/tomato-wokwi-ingest.service
```

- [ ] **Step 2: Create the publisher unit.** Use the same dedicated paths and systemd hardening, add `Environment=WOKWI_SIMULATOR_PUBLISHER_ENABLED=true`, omit `EnvironmentFile`, and order it after `tomato-wokwi-ingest.service`.

```bash
git show a26d951:deploy/systemd/tomato-wokwi-simulator.service
```

- [ ] **Step 3: Document RackNerd installation, key entry, start order, verification, and rollback.** The runbook must pin Node.js `v24.18.0` from the official Node.js distribution for x86_64 Ubuntu 24.04, verify the archive against the official `SHASUMS256.txt`, install it under `/opt/tomato-wokwi/runtime`, and describe `npm ci --omit=dev` in the release directory. It must include the exact safe cloud preflight SQL from Task 3, but no SQL that changes remote state.

- [ ] **Step 4: Document the protected environment file without printing its value.** The runbook must instruct `sudoedit /etc/tomato-wokwi-ingest/cloud.env` with `WOKWI_INGEST_PROFILE=cloud`, the known project HTTPS URL, and the server-only key copied directly from Supabase into the remote editor. It must set owner `root:tomato-iot`, mode `0640`, and prohibit `cat`, shell arguments, Git, or chat for the key.

- [ ] **Step 5: Clarify README behavior.** State that the receiver is normally paired with the RackNerd publisher for autonomous demo data, while local Wokwi publishing must remain stopped when the RackNerd publisher is enabled. Keep the public HiveMQ warning and explicitly say the current receiver uses the restricted RPC-only path.

- [ ] **Step 6: Check documentation whitespace.**

Run: `git diff --check`
Expected: no whitespace errors.

- [ ] **Step 7: Commit only the two units and their deployment documentation.**

```bash
git add deploy/systemd/tomato-wokwi-ingest.service deploy/systemd/tomato-wokwi-simulator.service docs/deployment/racknerd-simulated-telemetry.md services/wokwi-ingest/README.md
git commit -m "docs: add RackNerd simulated telemetry deployment"
```

### Task 3: Read-Only Cloud and RackNerd Preflight

**Files:**
- No repository files or remote database rows are modified.

**Interfaces:**
- Input: read-only query results from the linked Supabase SQL Editor and read-only RackNerd SSH inspection.
- Output: an explicit preflight record of migration versions, function presence/privilege/body, cleanup scope, host architecture/resources, and current service/listener state.

- [ ] **Step 1: Check the remote migration ledger in Supabase SQL Editor.** Run this query and require exactly the three expected versions before proceeding:

```sql
select version
from supabase_migrations.schema_migrations
where version in ('20261127000000', '20261127000001', '20261128000000')
order by version;
```

Expected: one row for each requested version. If the history cannot be read or a version is absent, stop and report; do not push or repair migrations.

- [ ] **Step 2: Verify the ingestion RPC exists and `service_role` can execute it.** Run only after Step 1 confirms the RPC migration version:

```sql
select to_regprocedure('public.ingest_wokwi_simulated_telemetry(text,timestamptz,jsonb)') is not null as function_installed;
```

Expected: `true`. Then run:

```sql
select has_function_privilege(
  'service_role',
  'public.ingest_wokwi_simulated_telemetry(text,timestamptz,jsonb)',
  'EXECUTE'
) as service_role_can_execute;
```

Expected: `true`. Read the current function body and confirm its device update is constrained to the selected simulator ID, not the whole greenhouse:

```sql
select pg_get_functiondef(
  'public.ingest_wokwi_simulated_telemetry(text,timestamptz,jsonb)'::regprocedure
);
```

- [ ] **Step 3: Verify the cleanup task is active and scoped to simulated demo rows.**

```sql
select jobname, schedule, active,
  position('ingest_source = ''simulated''' in command) > 0 as filters_simulated,
  position('interval ''10 days''' in command) > 0 as retains_ten_days
from cron.job
where jobname = 'tomato-simulated-telemetry-cleanup';
```

Expected: one active job, schedule `17 3 * * *`, with both filter booleans true. If any result differs, stop before installing or starting services.

- [ ] **Step 4: Capture a read-only baseline for non-simulator demo devices.** Run this query and save its result for exact post-deployment comparison:

```sql
select device.code, device.status, device.status_source, device.last_seen_at
from public.devices as device
join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
where greenhouse.code = 'YC-TOMATO-01'
  and greenhouse.is_demo is true
  and device.code <> 'SIM-ESP32-01'
order by device.code;
```

- [ ] **Step 5: Inspect RackNerd without changing it.** Through the existing SSH alias, check `uname -m`, `free -h`, active states for `canopyos-web.service`, `cloudflared.service`, and `sing-box`, and `ss -lnt`. Require x86_64 and at least 256 MiB `MemAvailable`; otherwise stop and reassess the 1 GiB host capacity. Record listeners and existing service states as the rollback baseline. Confirm Node is not already installed or record its version; do not restart existing services.

- [ ] **Step 6: Confirm the local Wokwi publisher is stopped.** Do not start RackNerd publishing while the user's local Wokwi simulator is publishing the same device/topic.

### Task 4: Install the Isolated Runtime and Release on RackNerd

**Files:**
- RackNerd-only: `/opt/tomato-wokwi/runtime`, `/opt/tomato-wokwi/releases/$(git rev-parse --short HEAD)`, `/opt/tomato-wokwi/current`, `/etc/tomato-wokwi-ingest/cloud.env`, and the two new unit files under `/etc/systemd/system`.
- No existing website, tunnel, proxy, DNS, or firewall files are changed.

**Interfaces:**
- Runtime: official Node.js `v24.18.0` Linux x64 archive, checksum verified before extraction.
- Release: locally built `services/wokwi-ingest/dist`, `package.json`, and `package-lock.json`; `current` points to the release being deployed. The audited source remains in the committed local Git revision.
- Secret: receiver-only `EnvironmentFile`; publisher unit receives no Supabase key.

- [ ] **Step 1: Build the production artifact locally and rerun the full service test/build gate.**

Run: `npm --prefix services/wokwi-ingest ci`
Expected: dependency install completes from the committed lockfile.

Run: `npm --prefix services/wokwi-ingest test && npm --prefix services/wokwi-ingest run build`
Expected: all service tests pass and the TypeScript build completes.

- [ ] **Step 2: Download and verify Node.js `v24.18.0` for the confirmed x86_64 host.** On RackNerd, download the archive and official checksum file; verify the exact archive entry before extracting. Stop if the checksum fails or the host architecture is not x86_64.

```bash
release_dir="$(mktemp -d)"
cd "$release_dir"
curl -fsSLO https://nodejs.org/dist/v24.18.0/node-v24.18.0-linux-x64.tar.xz
curl -fsSLO https://nodejs.org/dist/v24.18.0/SHASUMS256.txt
grep ' node-v24.18.0-linux-x64.tar.xz$' SHASUMS256.txt | sha256sum --check --strict
```

- [ ] **Step 3: Create the dedicated system account and directories.** Create non-login `tomato-iot`; create `/opt/tomato-wokwi/runtime`, `/opt/tomato-wokwi/releases`, and `/etc/tomato-wokwi-ingest` with root ownership and only the service group read access to release files and the key file.

- [ ] **Step 4: Install Node and verify its runtime.** Extract the verified archive under `/opt/tomato-wokwi/runtime`; confirm `/opt/tomato-wokwi/runtime/bin/node --version` reports `v24.18.0` and `npm --version` succeeds. Do not alter system-wide Node installations or package sources.

- [ ] **Step 5: Transfer the committed release artifact to a versioned release directory.** Set `release_id="$(git rev-parse --short HEAD)"` in the local deployment shell and transfer only the built service files, `package.json`, and `package-lock.json` to `/opt/tomato-wokwi/releases/$release_id`. Install files as root-owned and service-group-readable, run `/opt/tomato-wokwi/runtime/bin/npm ci --omit=dev` inside `services/wokwi-ingest`, then atomically point `/opt/tomato-wokwi/current` at that release. Do not include `.env*`, screenshots, Git metadata, or unrelated worktree files.

- [ ] **Step 6: Create the remote key file through a protected editor.** Create `/etc/tomato-wokwi-ingest/cloud.env` with mode `0640`, owner `root:tomato-iot`; use `sudoedit` to enter the project URL and server-only key directly on RackNerd. Verify metadata with `stat`, never print the file contents.

- [ ] **Step 7: Install only the two new units and reload systemd.** Copy the committed unit files to `/etc/systemd/system`, run `systemctl daemon-reload`, and verify each unit with `systemd-analyze verify`. Do not alter existing units.

### Task 5: Start the Receiver, Then the Publisher

**Files:**
- No new files beyond Task 4; no database migration changes.

**Interfaces:**
- Receiver readiness event: `broker_subscribed`.
- Publisher readiness events: `simulator_broker_connected`, followed by `simulator_message_published` with four readings.
- Receiver acceptance event: `message_accepted` for `SIM-ESP32-01` with four readings.

- [ ] **Step 1: Start and inspect only the receiver.** Run `systemctl enable --now tomato-wokwi-ingest.service`, inspect `systemctl status`, and inspect a bounded journal window. Require `broker_subscribed`; if missing, leave the publisher stopped and investigate only outbound connectivity/config without changing firewall rules.

- [ ] **Step 2: Start the publisher after receiver readiness.** Run `systemctl enable --now tomato-wokwi-simulator.service`; verify it reaches the broker and publishes at approximately 10-second intervals.

- [ ] **Step 3: Verify receiver acceptance without exposing payloads.** Confirm each accepted batch logs `deviceCode=SIM-ESP32-01` and `readings=4`; confirm journal output contains no MQTT payload or Supabase key. If the receiver rejects data or logs unexpected errors, immediately stop both new units and retain all data for diagnosis.

### Task 6: Verify Cloud Data, Website Refresh, and Rollback Readiness

**Files:**
- No application/frontend files are modified.
- If implementation documentation needs its final operational result, update only `docs/deployment/racknerd-simulated-telemetry.md`.

**Interfaces:**
- Cloud verification: recent `sensor_readings` for `SIM-ESP32-01` show all four metrics and `ingest_source = 'simulated'`.
- Website verification: existing dashboard refresh displays new timestamps within about 90 seconds.
- Isolation verification: the non-simulator device baseline from Task 3 is unchanged; existing services and listeners match the preflight snapshot.

- [ ] **Step 1: Query Supabase for recent simulator rows.** Run this read-only query and require recent rows for all four metrics with source `simulated`:

```sql
select reading.metric, reading.recorded_at, reading.ingest_source
from public.sensor_readings as reading
join public.devices as device on device.id = reading.device_id
where device.code = 'SIM-ESP32-01'
  and reading.recorded_at > now() - interval '2 minutes'
order by reading.recorded_at desc;
```

- [ ] **Step 2: Compare non-simulator device state with the preflight baseline.** Require `code`, `status`, `status_source`, and `last_seen_at` to match exactly for all other demo devices. If any differ, stop both new services and investigate; do not repair device data automatically.

- [ ] **Step 3: Verify the deployed website without rebuilding it.** Open the existing operations dashboard and wait one refresh/cache cycle (up to about 90 seconds). Require updated simulated readings and no change to unrelated website routes or login behavior.

- [ ] **Step 4: Verify service and network boundaries.** Confirm both new units are active, inspect their bounded logs, compare `ss -lnt` and existing service states with the preflight, and check memory usage. Require no new inbound listener and no restart or configuration change to web, Tunnel, or sing-box.

- [ ] **Step 5: Exercise the documented stop/rollback commands without deleting cloud data.** Document `systemctl disable --now tomato-wokwi-simulator.service tomato-wokwi-ingest.service` as the immediate stop. Rollback is limited to those two units and their dedicated files; leave Supabase rows, migration history, website, Tunnel, sing-box, DNS, firewall, and other services untouched.

- [ ] **Step 6: Commit only final deployment documentation updates and implementation files.** Do not push to GitHub unless the user separately asks for a repository push; the RackNerd release is transferred from the verified local commit.
