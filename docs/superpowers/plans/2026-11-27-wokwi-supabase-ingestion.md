# Wokwi 模拟遥测接入 Supabase Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 Wokwi ESP32 每 10 秒发布的模拟遥测安全写入 Supabase 云端，并在云端验收后用独立配置验证同一链路写入本地 Supabase。

**Architecture:** 保持现有正式 MQTT 桥接服务不变，新增独立的 Node.js 接收器，只订阅固定 HiveMQ Wokwi 主题并调用专用 RPC。数据库将 Wokwi 映射到 `YC-TOMATO-01` 中未放置的 `SIM-ESP32-01`，读数和设备状态均保留 `simulated` 来源；前端只补 Wi-Fi 协议和准确的模拟来源文案。

**Tech Stack:** Supabase CLI/PostgreSQL/pgTAP；Node.js 22、TypeScript、MQTT.js 5、Zod 4、`@supabase/supabase-js` 2；Vue 3、Vitest。

**Spec:** `docs/superpowers/specs/2026-11-27-wokwi-supabase-ingestion-design.md`

## Global Constraints

- 固定 MQTT 主题为 `wokwi-demo/yc-tomato/SIM-TOMATO-01/devices/SIM-ESP32-01/telemetry`；仅接受载荷身份 `SIM-ESP32-01` 和四项核心指标及其现有单位。
- `message_id` 必须匹配固件格式 `SIM-ESP32-01-<Unix秒>-<正整数序号>`，其中 Unix 秒与 `recorded_at` 一致。
- 写入只映射至 `YC-TOMATO-01` 下独立模拟设备 `SIM-ESP32-01`，绝不修改 STM32 节点、`GW-01`、正式 MQTT RPC 或其状态。
- 所有 Wokwi 遥测写入 `ingest_source = 'simulated'`；模拟设备未收到第一条数据前不能显示在线，空间位置保持 `unplaced`。
- `service_role` 只放在被 Git 忽略的接收器环境文件中；不得进入 Wokwi 固件、网页、日志、命令历史或 Git。
- HiveMQ 公共 Broker 仅用于模拟演示；不得发布真实温室数据、个人信息或凭据，不得用于生产接入。
- 云端先行，云端成功后再以独立环境文件验证本地 Supabase；不做双写。
- 云迁移前必须核对远端迁移历史、待应用版本和 30 天模拟数据清理任务；远端状态无法读取或存在未审阅迁移时停止，不重置数据库、不盲目推送全部迁移。
- 现有工作区包含大量用户改动；实现时只修改本计划列出的文件，不清理、覆盖、暂存或提交无关改动。

## Review Focus

- 错误主题或伪造 greenhouse/device 身份：接收器和数据库都拒绝，且不触及任何实体设备。
- 缺失、重复、额外字段、未知指标、错误单位或畸形 JSON：接收器拒绝，不产生读数。
- 过期/超前时间戳、过快新消息和重复投递：数据库拒绝越界/过快新批次；相同模拟设备、指标和时间戳的重投保持幂等。
- 与既有 `seed` 或 `mqtt` 唯一键冲突：拒绝模拟写入并保留原行；不得清理或覆盖非模拟来源。
- MQTT/Supabase 短暂断连、进程退出和日志输出：客户端可重连并可正常关闭，日志不含密钥、完整凭据 URL 或遥测原始载荷。

---

## Files and Responsibilities

- Create `supabase/migrations/20261127000000_wokwi_simulated_ingestion.sql`：允许 `wifi` 协议；幂等注册专属模拟传感节点、四个通道和未放置空间记录。
- Create `supabase/migrations/20261127000001_wokwi_simulated_telemetry_rpc.sql`：定义仅 `service_role` 可执行的专用模拟入库 RPC。
- Create `supabase/tests/tomato_wokwi_simulated_ingestion_test.sql`：验证设备映射、来源隔离、数据校验、权限、幂等、限流和既有读数保护。
- Create `services/wokwi-ingest/`：隔离的 MQTT 接收服务、严格报文解析、Supabase RPC 仓储、服务启动/退出、单元测试与使用说明；不得复用或改写 `services/mqtt-bridge`。
- Modify `web/src/features/dashboard/types.ts`：设备协议联合类型增加 `wifi`。
- Modify `web/src/features/ops/DevicesPage.vue` and `web/src/features/ops/DevicesPage.test.ts`：增加 Wi-Fi 展示与筛选选项并测试。
- Modify `web/src/components/MetricGrid.vue` and `web/src/components/MetricGrid.test.ts`：将 `simulated` 来源统一显示为“模拟数据”，不再使用依赖本地存储位置的文案。
- Modify `simulators/wokwi-esp32/README.md`：更新 Wokwi 与 Supabase 的边界说明、云端接收器启动与安全配置步骤；固件不加入云端密钥。

### Task 1: Database Boundary and Dedicated Simulated Ingestion RPC

**Files:**
- Create: `supabase/tests/tomato_wokwi_simulated_ingestion_test.sql`
- Create: `supabase/migrations/20261127000000_wokwi_simulated_ingestion.sql`
- Create: `supabase/migrations/20261127000001_wokwi_simulated_telemetry_rpc.sql`

**Interfaces:**
- Produces: `public.ingest_wokwi_simulated_telemetry(p_message_id text, p_recorded_at timestamptz, p_measurements jsonb) returns integer`.
- The RPC accepts exactly one batch with metrics `air_temperature`, `air_humidity`, `soil_moisture`, `light_intensity`; units are `°C`, `%`, `%`, `lx`, respectively. It validates the fixed message-ID prefix and timestamp epoch, and resolves greenhouse/device internally by fixed codes; callers cannot select another device.
- The RPC uses `sensor_readings` unique key `(device_id, metric, recorded_at)` for idempotency, sets `received_at = now()` and `ingest_source = 'simulated'`, and updates only the dedicated device's simulated presence after valid ingestion.

- [x] **Step 1: Add pgTAP cases** to assert the function signature, Wi-Fi protocol constraint, four registered channels, device `SIM-ESP32-01` under `YC-TOMATO-01`, and `device_placements.placement_status = 'unplaced'`. Add cases proving valid service-role ingestion writes four simulated rows and marks only that device simulated/online.
- [x] **Step 2: Run the database test before the migration** with `npm exec -- supabase test db`; expected: the new Wokwi assertions fail because the dedicated RPC/device are not present.
- [x] **Step 3: Implement the schema migration** with an idempotent `wifi` protocol constraint and the single simulator device (`sensor_node`, Wokwi ESP32 model note, no gateway, null signal, initially offline); add exactly four matching sensor channels and one `unplaced` placement. Do not edit historical migrations or existing MQTT functions.
- [x] **Step 4: Add RPC rejection tests** for non-service roles, wrong greenhouse/device mapping, missing/extra/duplicate metrics, invalid units, malformed message ID or ID/timestamp mismatch, timestamps outside ±5 minutes, too-fast new batches (under 5 seconds), and conflict with a `seed`/`mqtt` row. Assert conflict rows and all non-simulator devices remain unchanged.
- [x] **Step 5: Implement RPC validation and least privilege** in `20261127000001_wokwi_simulated_telemetry_rpc.sql`: fix target greenhouse/device internally; require a demo greenhouse and exact metric set/units/quality; reject invalid timestamp and new writes faster than one batch per 5 seconds while allowing exact duplicate timestamps idempotently; reject conflicts with any non-`simulated` row; revoke execution from `public`, `anon`, and `authenticated`, and grant only `service_role`.
- [x] **Step 6: Run the focused Wokwi pgTAP suite**; `npm exec -- supabase test db supabase/tests/tomato_wokwi_simulated_ingestion_test.sql` passes all 27 checks, including sensor-range and MQTT-source conflict validation. The broader suite also ran; it retains the unrelated migration-include path and open-alarm seed failures documented in the SDD ledger.

### Task 2: Strict Wokwi Message Contract and RPC Repository

**Files:**
- Create: `services/wokwi-ingest/src/contracts.ts`
- Create: `services/wokwi-ingest/src/contracts.test.ts`
- Create: `services/wokwi-ingest/src/ingest.ts`
- Create: `services/wokwi-ingest/src/ingest.test.ts`
- Create: `services/wokwi-ingest/src/supabaseIngest.ts`
- Create: `services/wokwi-ingest/src/supabaseIngest.test.ts`
- Create: `services/wokwi-ingest/package.json`
- Create: `services/wokwi-ingest/package-lock.json`
- Create: `services/wokwi-ingest/tsconfig.json`

**Interfaces:**
- `parseWokwiTelemetry(topic: string, payload: Buffer, now?: Date): { accepted: true; message: WokwiTelemetry } | { accepted: false; reason: string }`.
- `WokwiTelemetry` has the exact firmware envelope: `schema_version: 1`, `message_id`, UTC `recorded_at`, and four `measurements` with metric/value/unit/quality.
- `createWokwiTelemetryRepository(client: Pick<SupabaseClient, 'rpc'>)` returns `ingest(message: WokwiTelemetry): Promise<number>` and calls `ingest_wokwi_simulated_telemetry` with named parameters.

- [x] **Step 1: Create the minimal service test scaffold** in `package.json`, `package-lock.json`, and `tsconfig.json` with Node `>=22`, TypeScript, MQTT.js, Zod, `@supabase/supabase-js`, `tsx`, and a `test` script; do not implement service behavior yet.
- [x] **Step 2: Write contract and repository tests** for the exact topic and firmware envelope; assert rejection for alternate topic/device, malformed JSON, unknown/duplicate/missing/extra metrics, invalid units, non-finite numbers, malformed IDs or ID/timestamp mismatch, timestamps outside ±5 minutes, and exact RPC name/argument mapping.
- [x] **Step 3: Run `npm --prefix services/wokwi-ingest test`**; expected: the new tests fail because the parser and repository modules are not implemented yet.
- [x] **Step 4: Implement strict parsing** in `contracts.ts` and `ingest.ts` with Zod strict objects, fixed topic matching, fixed simulator identity, the four exact metric/unit pairs, payload cap of 16 KiB, and injectable clock for deterministic timestamp tests.
- [x] **Step 5: Implement `createWokwiTelemetryRepository`** in `supabaseIngest.ts`; return the RPC's accepted reading count and throw its error for runtime retry handling.
- [x] **Step 6: Run `npm --prefix services/wokwi-ingest test`**; expected: all parser and repository tests pass.

### Task 3: Isolated MQTT Runtime and Cloud/Local Configurations

**Files:**
- Modify: `services/wokwi-ingest/package.json`
- Create: `services/wokwi-ingest/.env.example`
- Create: `services/wokwi-ingest/src/main.ts`
- Create: `services/wokwi-ingest/src/main.test.ts`
- Create: `services/wokwi-ingest/README.md`

**Interfaces:**
- `loadWokwiIngestEnvironment(environment)` requires `SUPABASE_URL` (HTTPS for cloud; loopback HTTP permitted only for local profile) and `SUPABASE_SERVICE_ROLE_KEY`; MQTT topic and simulator identity remain fixed constants, not environment overrides.
- Runtime subscribes only to `wokwi-demo/yc-tomato/SIM-TOMATO-01/devices/SIM-ESP32-01/telemetry`, QoS 0, and exposes no listening port.
- Scripts: `test`, `build`, `start:cloud` using ignored `.env.cloud`, and `start:local` using ignored `.env.local`.

- [x] **Step 1: Add runtime tests** for required/malformed environment, refusal of a non-HTTPS cloud URL or non-loopback local URL, exact-topic subscription, rejected message counts, transient RPC retry/reconnect, graceful close, and redacted logs.
- [x] **Step 2: Implement environment loading and runtime** in `main.ts`; connect to the public broker without publishing, subscribe to the exact topic only, pass accepted messages to the RPC repository, retry transient cloud errors with bounded backoff, log only event/count/time/reason, and close MQTT on `SIGINT`/`SIGTERM`.
- [x] **Step 3: Add cloud/local startup scripts and `.env.example`**. Document separate ignored `.env.cloud` and `.env.local` files; cloud points at the linked project HTTPS API, local points at `http://127.0.0.1:54321`. Keep each `service_role` key out of terminal arguments and checked-in files.
- [x] **Step 4: Write the service README** with exact cloud-first and local-second commands and key-handling instructions; link it from the Wokwi README.
- [x] **Step 5: Verify secret hygiene** with `git check-ignore services/wokwi-ingest/.env.cloud services/wokwi-ingest/.env.local`, then run `npm --prefix services/wokwi-ingest test` and `npm --prefix services/wokwi-ingest run build`; expected: both pass and both env paths are ignored.

### Task 4: Minimal Device/Reading Source Labels and Operator Instructions

**Files:**
- Modify: `web/src/features/dashboard/types.ts`
- Modify: `web/src/features/ops/DevicesPage.vue`
- Modify: `web/src/features/ops/DevicesPage.test.ts`
- Modify: `web/src/components/MetricGrid.vue`
- Modify: `web/src/components/MetricGrid.test.ts`
- Modify: `simulators/wokwi-esp32/README.md`

**Interfaces:**
- `Device.protocol` becomes `'ethernet' | 'zigbee' | 'wifi'`; the display label is `Wi-Fi`.
- The protocol filter includes `wifi`; existing status and simulation semantics do not change.
- `SensorReading.ingest_source === 'simulated'` displays `模拟数据` regardless of whether Supabase is local or cloud.

- [x] **Step 1: Add failing Vue tests** for the `SIM-ESP32-01` Wi-Fi row/filter and for `simulated` reading source text `模拟数据`.
- [x] **Step 2: Run `npm --prefix web test -- src/features/ops/DevicesPage.test.ts src/components/MetricGrid.test.ts`**; expected: the new assertions fail before the type/label change.
- [x] **Step 3: Add the Wi-Fi protocol type/filter/label and neutral simulated-source label** without changing queries, status calculation, or other page behavior.
- [x] **Step 4: Update the Wokwi README** with the sequence “start receiver → run Wokwi simulator”, separate cloud/local `.env` selection, cloud key setup without sharing it in chat, accepted-message logs, cloud read-back checks, and the warning that this remains simulated data over a public test broker.
- [x] **Step 5: Run the targeted Vue tests and `npm --prefix web run typecheck`**; expected: both pass.

### Task 5: Local End-to-End Verification and Cloud Rollout Gate

**Files:**
- No additional source files. Use the previous tasks' tests and runbook.

**Interfaces:**
- Cloud profile is the first operational target; local profile is run only after cloud ingestion has been read-back verified. The two profiles never run simultaneously by default.

- [x] **Step 1: Run local verification**: `npm exec -- supabase test db`, `npm --prefix services/wokwi-ingest test`, `npm --prefix services/wokwi-ingest run build`, `npm --prefix web test -- src/features/ops/DevicesPage.test.ts src/components/MetricGrid.test.ts`, `npm --prefix web run typecheck`, and `bash simulators/wokwi-esp32/tests/run.sh`. The focused Wokwi suite (27), service tests (19), web tests (10), typecheck, build, Playwright device-filter flow, and firmware tests (8) pass; the full database suite retains the unrelated include-path and open-alarm seed failures documented in the ledger.
- [ ] **Step 2: Inspect the linked project's migration ledger read-only** with `npm exec -- supabase migration list --remote`; compare every pending version to the repository migration files. Attempted against production project `ebsxgelffzaykdizmnnt`: `DbConnectError: Connection terminated unexpectedly`; stop before any cloud write and retry only after the remote database is reachable.
- [ ] **Step 3: Confirm remotely that the simulated-data cleanup migration/job is applied** and still deletes only `ingest_source = 'simulated'` rows in demo greenhouses older than 30 days. If missing or wider than that boundary, stop and report rather than modifying the job as part of this task.
- [ ] **Step 4: Preview remote migration changes** with `npm exec -- supabase db push --dry-run --remote`. Proceed only if every pending migration is reviewed and in scope; if unrelated pending migrations appear, request user direction because `db push` applies the pending set, not a single selected migration.
- [ ] **Step 5: Apply reviewed cloud migrations** with `npm exec -- supabase db push --remote`, then rerun `npm exec -- supabase migration list --remote`; expected: the intended version is marked applied and no unreviewed versions were applied. Never run `db reset` against the remote project.
- [ ] **Step 6: Configure `.env.cloud` privately, start the receiver, and run Wokwi**. Confirm receiver accepted counts and inspect the cloud greenhouse page/read-only database for four current readings from `SIM-ESP32-01`, `ingest_source = 'simulated'`, `status_source = 'simulated'`, and no changed STM32/GW-01 state.
- [ ] **Step 7: After cloud acceptance, start the local Supabase stack without resetting it, apply the pending migration with `npm exec -- supabase migration up`, configure `.env.local`, and repeat the four-reading/local-source checks.** If local schema migration fails or requires destructive reset, stop and ask before proceeding.

## Self-Review

- **Spec coverage:** fixed Wokwi topic and identity, exact four metrics/units, new simulation-only RPC, unique unplaced simulator device, service-role boundary, public Broker warning, rate/time bounds, simulated UI labels, secret handling, 30-day cleanup check, cloud-first/local-second rollout, and remote migration safety each have an owning task.
- **Step scan:** each implementation step creates one testable deliverable; cloud mutation is separated behind migration history, cleanup, and dry-run checks.
- **Type consistency:** the RPC signature and parameters match the repository adapter; `Device.protocol` and page label/filter use `wifi`; readings retain existing `ingest_source` vocabulary.
- **Review Focus coverage:** each of the five listed failure classes has explicit parser, database, runtime, or end-to-end assertions.
- **Proportion:** the plan is organized as a vertical slice with independent tests per task and avoids redesigning the existing MQTT bridge or database model.
