# Tomato MQTT Ingestion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a local Mosquitto broker on TCP 1883 and a validated Node.js bridge that accepts gateway telemetry and writes it idempotently to local Supabase.

## 调整后的执行顺序

- 当前阶段跳过网页图片、照片和装饰素材；现有页面以真实项目名称、设备/数据状态和 CSS 视觉层级呈现，不因图片素材阻塞验收。
- 当前优先完成本机 MQTT -> Bridge -> 本地 Supabase 闭环、权限验证、运行说明和前端健康状态联调。
- 后续再根据用户提供的实地照片决定是否加入图片；物理 ZigBee 网关接入与 LAN 暴露仍需单独确认设备网段和主机防火墙后进行。
- 在计划中保留未完成步骤；只有有测试或本机运行证据的步骤才标记完成。

## 当前进度与等待项

- 已完成并通过自动化验证：本地 Supabase ingestion RPC/权限/幂等性、topic 与 JSON 合同、桥接重试/ACK/健康接口、模拟发布器和启动文档。数据库测试 107 项通过；桥接器本地 MQTT -> Supabase 集成测试 1 项通过。
- 已安全生成 Git 忽略的 `services/mqtt-bridge/.env`（权限 `0600`）和 `infra/mqtt/config/password_file`（属主账号可写、Mosquitto 组可读，权限 `0640`）。初始化脚本与当前密码文件都已按此权限修复。
- 本地 Broker 当前运行在 `127.0.0.1:1883`；端到端测试确认 bridge 订阅、授权样例发布、Supabase 本地入库及未知设备/非法 JSON 拒绝。尚待匿名访问拒绝、越权 Topic 拒绝和 Broker 重启恢复检查。密码和 service key 不输出到终端或聊天。
- 图片不属于当前验收条件；不接真机、不改防火墙/路由器、不连接或迁移托管 Supabase。

**Architecture:** Mosquitto enforces separate publisher/subscriber credentials and ACLs. A Node.js/TypeScript MQTT bridge validates versioned topic and JSON contracts, invokes narrowly granted Supabase ingestion RPCs, exposes a credential-free health endpoint only on `127.0.0.1:1880`, and is exercised with a local simulator before any physical gateway is connected.

**Tech Stack:** Mosquitto, Docker Compose, Node.js 22+, TypeScript, MQTT.js, Zod, Supabase JS, PostgreSQL 17/pgTAP, Node test runner with `tsx`.

**Spec:** `docs/superpowers/specs/2026-11-12-tomato-mqtt-ingestion-design.md`

## Global Constraints

- “当前阶段仅部署本机回环地址，不执行云端数据库迁移、不连接真实网关、不改路由器或发布公网端口。”
- “前端浏览器不直接连接 Broker；Supabase 服务密钥、数据库连接字符串和 MQTT 密码均不得进入 `VITE_*` 环境变量、前端构建产物或版本库。”
- “禁止匿名 MQTT。给网关发布者和桥接订阅者配置不同用户名/密码，ACL 仅允许各自需要的 topic。”
- “MQTT 1883 不加密传输用户名、密码及消息，因此当前 Broker 只绑定 `127.0.0.1`；本任务不开放项目 LAN、路由器转发或公网端口。”
- “模拟器写入仅使用本地 Supabase；不得把测试遥测误标成真机数据或自动上传托管项目。”
- “若无法确认网段/防火墙，就只在本机测试，不声称网关已可连接。”
- Host binding is fixed to `127.0.0.1:1883` in this phase; Compose has no LAN-address override. Any future LAN deployment is a separately confirmed phase after interface, device subnet and firewall review.
- Bridge secret is only the local Supabase service key sourced from the local Supabase CLI status; it is stored in an ignored service `.env`, never printed or committed. The bridge invokes RPCs only and does not use direct table writes.
- Frontend uses only `/api/mqtt/healthz` through the Vite dev proxy; port 1880 remains bound to loopback and port 1883 is MQTT only.
- All DB reset commands must include `--local`. Do not run `supabase db push`, remote reset, hosted SQL, cloud deployment, DNS changes or router port forwarding.

## File Map

- `services/mqtt-bridge/package.json`, `package-lock.json`, `tsconfig.json`：isolated bridge package and commands.
- `services/mqtt-bridge/src/contracts/topics.ts`、`telemetry.ts`、`schemas.ts`：topic parser and versioned Zod message schemas.
- `services/mqtt-bridge/src/ingest/handler.ts`、`supabaseIngest.ts`：validate MQTT envelope and call only the allowed Supabase ingestion RPCs.
- `services/mqtt-bridge/src/health.ts`、`main.ts`：credential-free health state, MQTT reconnect lifecycle and loopback HTTP server.
- `services/mqtt-bridge/src/**/*.test.ts`：pure tests for topic/schema/handler/health and RPC contract.
- `services/mqtt-bridge/scripts/publish-sample.ts`：publish test telemetry using configured local publisher credentials.
- `services/mqtt-bridge/.gitignore`：ignore `.env`, local credentials, `node_modules`, `dist`, coverage and logs.
- `infra/mqtt/compose.yaml`：Mosquitto container and fixed loopback-only host/port mapping.
- `infra/mqtt/config/mosquitto.conf`、`config/acl`：anonymous-disabled broker config and topic ACL; generated password file is ignored.
- `infra/mqtt/.gitignore`：ignore `config/password_file`, runtime data, logs and local `.env`.
- `supabase/migrations/20261113000000_tomato_mqtt_ingestion.sql`：`ingest_source` marker and restricted telemetry/gateway ingestion RPCs.
- `supabase/tests/tomato_mqtt_ingestion_test.sql`：pgTAP data validation, idempotence, device/greenhouse constraints and execute grants.
- `supabase/seed.sql`：explicitly mark simulated sample rows as `seed` on insert/upsert.
- `web/vite.config.ts`：development proxy `/api/mqtt` to `127.0.0.1:1880` (kept in sync with frontend plan).
- `web/src/features/ops/mqttHealth.ts` and integration page files from the frontend plan consume the health contract; MQTT backend work must not edit frontend layout beyond its health contract/proxy.
- `services/mqtt-bridge/README.md`：local-only bring-up, credential generation, test publish and shutdown; distinguish local simulation from actual gateway readiness.

---

### Task 1: Define Ingestion Source and Restricted Supabase RPCs

**Files:**
- Create: `supabase/tests/tomato_mqtt_ingestion_test.sql`
- Create: `supabase/migrations/20261113000000_tomato_mqtt_ingestion.sql`
- Modify: `supabase/seed.sql`
- Modify: `supabase/tests/tomato_seed_test.sql`

**Interfaces:**
- Consumes: existing `greenhouses`, `devices`, `sensor_readings` schema and private operator/RLS migration.
- Produces: `sensor_readings.ingest_source text CHECK (ingest_source IN ('seed','mqtt'))`; `public.ingest_telemetry(p_greenhouse_code text, p_device_code text, p_recorded_at timestamptz, p_measurements jsonb) RETURNS integer`; `public.ingest_gateway_status(p_greenhouse_code text, p_gateway_code text, p_reported_at timestamptz, p_status text) RETURNS void`.
- RPCs are `SECURITY DEFINER`, use fixed `search_path = pg_catalog`, fully qualify application tables, revoke execute from `PUBLIC`, `anon` and `authenticated`, and grant execute only to `service_role`.

- [x] **Step 1: Add pgTAP assertions before the migration**

Create deterministic fixtures for one greenhouse, gateway, and sensor node. Assert `ingest_source` exists, seeded rows have `seed`, service-role can call ingestion, authenticated and anon cannot, valid telemetry inserts the expected rows with source `mqtt`, and a duplicate `(device_id, metric, recorded_at)` leaves exactly one row. Assert wrong greenhouse/device relationship, gateway-as-sensor, unknown metric, wrong unit, invalid quality, empty/oversized measurement list, null/unknown gateway status, and older telemetry fail or preserve current presence as appropriate. Assert a gateway status updates only the gateway's status/last-seen values.

- [x] **Step 2: Run the new database test for RED**

Run: `npx supabase test db`

Expected: the new assertions fail because the source field and ingestion functions do not exist. If local Supabase is not running, first run `npx supabase start`; an environment startup failure is not a valid RED result.

- [x] **Step 3: Implement the additive migration**

Add `ingest_source text not null default 'seed'` with a check limited to `seed` and `mqtt`. Create `ingest_telemetry` to resolve `p_greenhouse_code` and `p_device_code`, require the sensor node to belong to the given greenhouse and have a registered gateway, validate each JSON measurement against the existing metric/unit/quality constraints, upsert on `(device_id, metric, recorded_at)`, set `received_at = now()` and `ingest_source = 'mqtt'`, update only the sensor node's `last_seen_at/status` when the event timestamp is newer, and return the number of measurements written. Reject empty batches, duplicate metric names inside a batch, malformed fields and unregistered devices before any write.

Create `ingest_gateway_status` to require a registered `device_type = 'gateway'` in the given greenhouse and a status in `online | offline | maintenance`; update only that gateway's `status` and `last_seen_at`. Set each function's `search_path` to `pg_catalog`, use qualified names, revoke default execute grants, then grant only `service_role`.

- [x] **Step 4: Mark demo seed rows explicitly**

Add `ingest_source` to the `sensor_readings` seed insert and `ON CONFLICT` update, setting it to `seed`. Keep the existing deterministic demo data and timestamps unchanged.

- [x] **Step 5: Apply locally and verify the schema contract**

Run: `npx supabase db reset --local`

Run: `npx supabase test db`

Expected: all existing schema/access/seed tests and the new RPC grant, validation and idempotence assertions pass. Do not use a remote target.

---

### Task 2: Create MQTT Topic and Payload Contracts

**Files:**
- Create: `services/mqtt-bridge/package.json`
- Create: `services/mqtt-bridge/package-lock.json`
- Create: `services/mqtt-bridge/tsconfig.json`
- Create: `services/mqtt-bridge/.gitignore`
- Create: `services/mqtt-bridge/src/contracts/topics.ts`
- Create: `services/mqtt-bridge/src/contracts/topics.test.ts`
- Create: `services/mqtt-bridge/src/contracts/schemas.ts`
- Create: `services/mqtt-bridge/src/contracts/schemas.test.ts`

**Interfaces:**
- Consumes: the topic and JSON contracts in the MQTT design spec.
- Produces: `parseTopic(topic: string): { kind: 'telemetry'; greenhouseCode: string; deviceCode: string } | { kind: 'gatewayStatus'; greenhouseCode: string; gatewayCode: string }`; Zod schemas `TelemetryMessageV1` and `GatewayStatusMessageV1`.

- [x] **Step 1: Configure the isolated bridge package**

Create a private ESM package with Node engine `>=22`, scripts `test: "tsx --test src/**/*.test.ts"`, `build: "tsc -p tsconfig.json"` and `start: "node --env-file=.env dist/main.js"`. Add runtime dependencies `mqtt`, `zod`, and `@supabase/supabase-js`; add development dependencies `typescript` and `tsx`. Run `npm --prefix services/mqtt-bridge install` to generate the lockfile. Keep `services/mqtt-bridge` independent of `web/package.json`.

- [x] **Step 2: Write topic parser tests**

Cover the exact valid topics `yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/STM32-T01/telemetry` and `yc/tomato/v1/greenhouses/YC-TOMATO-01/gateways/GW-01/status`; reject wrong root, wrong version, missing segments, extra segments, empty codes and unrecognized suffixes.

- [x] **Step 3: Run topic tests and verify RED**

Run: `npm --prefix services/mqtt-bridge test -- src/contracts/topics.test.ts`

Expected: the package command fails because the contract module is not implemented.

- [x] **Step 4: Write schema tests before implementation**

For telemetry, accept only `schema_version: 1`, non-empty `message_id`, timezone-qualified `recorded_at`, one to four measurements, metric/unit pairs `air_temperature/°C`, `air_humidity/%`, `soil_moisture/%`, `light_intensity/lx`, finite numeric values and `quality: good | suspect | invalid`. Reject wrong versions, malformed/ambiguous timestamps, duplicate metrics, `NaN`/infinite values, wrong units and extra payload fields that could spoof device identity. For gateway status, require `gateway_code`, timezone-qualified `reported_at`, and `online | offline | maintenance`.

- [x] **Step 5: Implement typed parser and schemas**

Use an anchored topic regex with exact path segments; return a discriminated union. Use Zod strict objects, `z.number().finite()`, explicit enums and ISO timestamp validation that requires `Z` or a numeric UTC offset. Do not use `device_code` from payload; topic identity is authoritative.

- [x] **Step 6: Verify contracts**

Run: `npm --prefix services/mqtt-bridge test -- src/contracts/topics.test.ts src/contracts/schemas.test.ts`

Expected: all accepted and rejected topic/schema cases pass.

---

### Task 3: Add Authenticated Mosquitto Broker Configuration

**Files:**
- Create: `infra/mqtt/compose.yaml`
- Create: `infra/mqtt/config/mosquitto.conf`
- Create: `infra/mqtt/config/acl`
- Create: `infra/mqtt/.gitignore`
- Create: `services/mqtt-bridge/scripts/init-local-mqtt.sh`
- Create: `services/mqtt-bridge/scripts/init-local-mqtt.test.ts`

**Interfaces:**
- Consumes: topic root `yc/tomato/v1/greenhouses/YC-TOMATO-01` and bridge subscriber identity `bridge`.
- Produces: `docker compose -f infra/mqtt/compose.yaml up -d` starts Mosquitto on `127.0.0.1:1883`; anonymous MQTT is disabled; `bridge` may subscribe to the configured telemetry/status topics; `gateway` may publish only under the greenhouse's node telemetry and gateway status topics.

- [x] **Step 1: Add local credential setup tests**

Test script argument validation and file permissions using a temporary test directory; assert no default password is embedded, Docker is required, the script invokes the Mosquitto image without `-b` or password command-line arguments, and it refuses to overwrite an existing password file.

- [x] **Step 2: Run setup script tests and verify RED**

Run: `npm --prefix services/mqtt-bridge test -- src/contracts/topics.test.ts scripts/init-local-mqtt.test.ts`

Expected: the credential setup script and its tests fail because they do not yet exist.

- [x] **Step 3: Add the Mosquitto configuration and ACL**

Set `allow_anonymous false`, use `/mosquitto/config/password_file` and `/mosquitto/config/acl`, set `persistence true`, `max_inflight_messages 10`, `max_queued_messages 100`, and a bounded `message_size_limit 16384`, persist broker data/logs into ignored local directories, and expose only TCP 1883. In Compose, hardcode the host binding to `127.0.0.1:1883:1883`; there is no environment override for LAN exposure in this phase. ACL grants `bridge` read access to the greenhouse's telemetry and gateway status subtrees and `gateway` write access only to those approved subtrees; deny all other topics by omission.

- [x] **Step 4: Add local password generation**

Implement an interactive script that uses `docker run --rm -it -v "$PWD/infra/mqtt/config:/mosquitto/config" eclipse-mosquitto:2 mosquitto_passwd` so the host does not need a separately installed Mosquitto CLI. Create ignored local credentials for separate `gateway` and `bridge` users; let `mosquitto_passwd` prompt without echo; keep the host account as file owner, set mode `0640`, and grant read access only to the Mosquitto container's `1883` group; print only paths and the next command. Do not pass passwords as arguments, echo entered passwords, or overwrite existing credentials by default.

- [ ] **Step 5: Start broker locally and test authorization**

Run the setup script, then `docker compose -f infra/mqtt/compose.yaml up -d`. The authenticated bridge subscription and allowed gateway publication are confirmed by the local end-to-end test. Still use `mosquitto_sub` to verify anonymous connection fails and gateway credentials cannot publish an unrelated topic. The host binding remains loopback-only and cannot be changed with an environment variable in this phase.

Expected: only the authorized local broker flows succeed; no network/router settings are modified.

---

### Task 4: Implement Validation-to-Supabase Ingestion Handler

**Files:**
- Create: `services/mqtt-bridge/src/ingest/handler.ts`
- Create: `services/mqtt-bridge/src/ingest/handler.test.ts`
- Create: `services/mqtt-bridge/src/ingest/supabaseIngest.ts`
- Create: `services/mqtt-bridge/src/ingest/supabaseIngest.test.ts`
- Modify: `services/mqtt-bridge/src/contracts/schemas.ts`

**Interfaces:**
- Consumes: `parseTopic`, `TelemetryMessageV1`, `GatewayStatusMessageV1` and an injected `TelemetryRepository`.
- Produces: `handleMqttMessage(topic: string, payload: Buffer, repository: TelemetryRepository): Promise<{ accepted: boolean; deviceCode: string | null; reason?: string }>`; `TelemetryRepository.ingestTelemetry(...)`; `TelemetryRepository.ingestGatewayStatus(...)`.

- [x] **Step 1: Write handler tests before implementation**

With a fake repository, test valid telemetry dispatches topic greenhouse/device identity and parsed timestamp/measurements; valid gateway status dispatches gateway identity; payload attempts to add a different device code are rejected; invalid JSON, unknown topic, wrong version, invalid schema and repository error all return/throw the documented rejected outcome without partial dispatch.

- [x] **Step 2: Run handler tests and verify RED**

Run: `npm --prefix services/mqtt-bridge test -- src/ingest/handler.test.ts`

Expected: Vitest/Node test runner reports the handler module is missing.

- [x] **Step 3: Implement all-or-nothing message validation**

Parse the topic first; parse JSON with a bounded payload size of 16 KiB; validate the matching message schema; ensure gateway/device codes in any payload match the topic; then call exactly one repository method. Return a bounded reason string that excludes raw payloads, credentials and environment values. Do not write individual measurements before the entire batch has passed validation.

- [x] **Step 4: Test the Supabase RPC adapter contract**

Mock the Supabase client and verify telemetry calls only `rpc('ingest_telemetry', { p_greenhouse_code, p_device_code, p_recorded_at, p_measurements })`; gateway status calls only `rpc('ingest_gateway_status', { p_greenhouse_code, p_gateway_code, p_reported_at, p_status })`; both propagate the original Supabase error. Assert there are no `.from(...).insert/update/upsert` calls.

- [x] **Step 5: Implement the server-only RPC adapter**

Create the Supabase client from server-side `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` only after startup validation. Do not include these names in frontend Vite variables. Implement the two RPC calls and export a repository interface usable by unit tests; do not call direct table writes.

- [x] **Step 6: Verify handler and adapter contracts**

Run: `npm --prefix services/mqtt-bridge test -- src/ingest/handler.test.ts src/ingest/supabaseIngest.test.ts`

Expected: schema failures make zero RPC calls, valid messages call the matching RPC once, and DB errors surface as rejected messages.

---

### Task 5: Add MQTT Lifecycle, Health Endpoint and Redacted Logging

**Files:**
- Create: `services/mqtt-bridge/src/health.ts`
- Create: `services/mqtt-bridge/src/health.test.ts`
- Create: `services/mqtt-bridge/src/main.ts`
- Create: `services/mqtt-bridge/src/main.test.ts`
- Modify: `services/mqtt-bridge/package.json`

**Interfaces:**
- Consumes: broker URL/user/password, the validated message handler, and the Supabase repository.
- Produces: `GET /healthz` on `127.0.0.1:1880`, returning `{ status: 'ok' | 'degraded', brokerConnected: boolean, ingestDegraded: boolean, startedAt: string, lastMessageAt: string | null, lastMessageDeviceCode: string | null, acceptedCount: number, rejectedCount: number }` with no credential fields.

- [x] **Step 1: Write health state tests**

Test initial disconnected state, connect event, disconnect/reconnect event, accepted and rejected counters, transient Supabase failure toggles `ingestDegraded` and a later success clears it, last device/time updates only after successful ingestion, and JSON output contains no property/value whose name includes `password`, `key`, `token`, or `secret`.

- [x] **Step 2: Run health tests and verify RED**

Run: `npm --prefix services/mqtt-bridge test -- src/health.test.ts`

Expected: health state module is missing.

- [x] **Step 3: Implement health state and HTTP response**

Keep health state in a pure object with an injected clock. Return status `ok` only when MQTT is connected and no Supabase ingest retry is active; otherwise `degraded`. Set `ingestDegraded` true when a valid message cannot yet be committed and clear it after a successful RPC. Update `lastMessageAt` and `lastMessageDeviceCode` only after the RPC succeeds. Expose exactly the documented fields and bind the HTTP server to `127.0.0.1:1880`. `/healthz` must not include environment/config, broker URL credentials or Supabase details; return 404 for other paths.

- [x] **Step 4: Write MQTT lifecycle and acknowledgement tests**

With an injected MQTT client factory, test connect subscribes only to the two exact greenhouse topic filters; a valid message's success PUBACK is produced only after its Supabase RPC resolves; permanently malformed payload returns a negative MQTT 5 reason code and increments rejected count; a transient repository failure sets `ingestDegraded`, does not acknowledge, retries five times with bounded exponential delay, then calls the public `client.reconnect()` method using the same client ID and `clean: false`; broker redelivery after reconnect is accepted idempotently; disconnect marks unhealthy; and shutdown unsubscribes/disconnects/closes HTTP cleanly.

- [x] **Step 5: Implement bridge startup and bounded logging**

Validate required env vars before opening a network listener; connect to `mqtt://127.0.0.1:1883` by default using MQTT protocol version 5, a stable client ID, `clean: false`, QoS 1 subscriptions and automatic reconnect. Configure Mosquitto queue limits in Task 3; do not rely on an undocumented MQTT.js queue option. Subscribe only to `yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/+/telemetry` and `yc/tomato/v1/greenhouses/YC-TOMATO-01/gateways/+/status`. Use MQTT.js `customHandleAcks` to validate and persist each inbound QoS 1 message before returning a success reason code in PUBACK. Permanently invalid messages increment rejected count and return MQTT 5 payload/authorization reason codes. On a transient Supabase error, set `ingestDegraded`, retry five times after 250, 500, 1,000, 2,000 and 4,000 ms; if all fail, call `client.reconnect()` with the same stable client ID and persistent session, without calling the ack callback, so the broker can redeliver. Clear `ingestDegraded` and increment accepted count only after the retry succeeds. The broker's configured queue cap is a deliberate finite outage buffer; document that a longer outage can exhaust it and that physical gateway use requires a separate availability review. Log event type, reason code, device code and timestamp only; never log credentials, full env, raw payload or Supabase response bodies.

- [x] **Step 6: Verify lifecycle and health endpoint**

Run: `npm --prefix services/mqtt-bridge test -- src/health.test.ts src/main.test.ts`

Run: `npm --prefix services/mqtt-bridge run build`

Expected: connection lifecycle, bounded health contract, shutdown and bridge TypeScript compilation pass.

---

### Task 6: Connect the Local Broker, Bridge and Supabase

**Files:**
- Create: `services/mqtt-bridge/src/integration/localFlow.test.ts`
- Create: `services/mqtt-bridge/scripts/publish-sample.ts`
- Create: `services/mqtt-bridge/README.md`
- Modify: `services/mqtt-bridge/package.json`
- Modify: `web/vite.config.ts`
- Modify: `supabase/tests/tomato_mqtt_ingestion_test.sql`

**Interfaces:**
- Consumes: local Supabase, Mosquitto 1883, bridge health 1880, and local generated credentials.
- Produces: documented one-command-at-a-time local bring-up; a sample publisher for telemetry/status; and end-to-end assertions from MQTT publish through Supabase RPC to persisted rows and health counters.

- [x] **Step 1: Write safe test-runner and publisher tests**

Test that integration setup refuses `SUPABASE_URL` values outside `localhost`, `127.0.0.1` and `::1`, refuses non-loopback `MQTT_URL`, and requires `MQTT_ALLOW_TEST_WRITE=true` before publishing. Test that the publisher uses only the exact sample topics, creates unique timestamp/message IDs, redacts credentials, and closes its client in `finally`. Use dependency injection for URL/env parsing and MQTT client creation so unit tests need neither Docker nor Supabase.

- [x] **Step 2: Run safety tests and verify RED**

Run: `npm --prefix services/mqtt-bridge test -- src/integration/localFlow.test.ts`

Expected: test runner guard/publisher imports fail because the safety module and publisher are missing.

- [x] **Step 3: Implement the sample publisher and local-only guard**

Publish one schema-valid telemetry payload to the exact `STM32-T01` topic and one gateway status payload to `GW-01/status`. Generate a unique timestamp and message ID for each run. Read credentials from the ignored service `.env`; redact them from output. Require `MQTT_ALLOW_TEST_WRITE=true`, local Supabase URL, and loopback MQTT URL for integration mode; refuse before publishing if any check fails. Close MQTT clients in `finally`.

- [x] **Step 4: Add end-to-end local flow assertions**

The opt-in integration test publishes unique telemetry, waits for accepted counters, then queries local Supabase to verify `ingest_source='mqtt'`, node `last_seen_at`, and two unique rows after duplicate publish. It verifies gateway status and rejected counters for an unknown device and malformed JSON. Topic/schema and database-level tests separately cover wrong greenhouse, invalid metric/unit, non-finite values and malformed timestamps. Broker restart recovery and ACL denial remain part of live acceptance after local credentials are configured. All queries target only the guarded loopback Supabase URL.

- [x] **Step 5: Implement test orchestration and run the local path**

Add scripts `mqtt:init`, `test`, `test:integration`, `build`, `start`; `test:integration` validates the local safety guard, starts the compiled bridge as a child process with a bounded timeout, waits for `GET http://127.0.0.1:1880/healthz`, runs the end-to-end cases, and stops the child in `finally`. It does not reset Supabase or run if environment checks fail.

Run: `npx supabase start`

Run: `npx supabase db reset --local`

Create `services/mqtt-bridge/.env` from local `npx supabase status -o env` output without echoing the service key. Generate local broker credentials with `npm --prefix services/mqtt-bridge run mqtt:init`, then start Mosquitto with loopback binding:

```bash
docker compose -f infra/mqtt/compose.yaml up -d
npm --prefix services/mqtt-bridge run test:integration
```

Expected: the complete local path passes; the test writes only to local Supabase.

- [x] **Step 6: Configure the frontend development proxy**

Set Vite `/api/mqtt` proxy target to `http://127.0.0.1:1880`, strip the `/api/mqtt` prefix so `/api/mqtt/healthz` reaches `/healthz`, and test the route from the browser only after the local bridge is running. Do not expose 1880 to LAN.

- [x] **Step 7: Document local operation and physical-device gate**

Write startup steps in this order: start local Supabase; local-only db reset; create ignored bridge `.env` from local Supabase status; run `mqtt:init`; start Mosquitto with fixed loopback binding; start bridge; publish simulator sample; open `/ops/integrations/mqtt`. Include stop commands and explain local test data is MQTT-sourced simulation, not proof that physical hardware is online. Describe LAN access only as a future, separately confirmed phase after the user confirms host IP, device subnet and firewall rules. No router port-forwarding instructions.

---

### Task 7: Full Local Acceptance and Secret/Network Audit

**Files:**
- Modify: `services/mqtt-bridge/README.md`
- Review: `services/mqtt-bridge`, `infra/mqtt`, `supabase/migrations`, `supabase/tests`, `web/src/features/ops/mqttHealth.ts`, `web/vite.config.ts`

**Interfaces:**
- Consumes: all tasks above.
- Produces: verified local-only MQTT ingress on 1883, loopback health endpoint on 1880 and repeatable tests; no physical gateway or hosted Supabase dependency.

- [x] **Step 1: Run all bridge unit tests and build**

Run: `npm --prefix services/mqtt-bridge test`

Run: `npm --prefix services/mqtt-bridge run build`

Expected: all topic/schema/handler/RPC/health tests pass and TypeScript emits the bridge build.

- [x] **Step 2a: Run the local database suite**

Run: `npx supabase db reset --local`

Run: `npx supabase test db`

Expected: all database grant, validation, seed and idempotence assertions pass.

- [x] **Step 2b: Run the bridge integration after local MQTT credentials are set**

Run: `npm --prefix services/mqtt-bridge run test:integration`

Expected: valid messages persist locally, duplicate telemetry remains idempotent and invalid messages increment the rejected counter.

- [ ] **Step 3: Verify host binding and broker authorization**

Inspect `docker compose -f infra/mqtt/compose.yaml ps` and `docker compose -f infra/mqtt/compose.yaml config` to confirm host mapping is exactly `127.0.0.1:1883`; also set `MQTT_BIND_ADDRESS=0.0.0.0` for a config-only check and confirm the mapping stays loopback-only. Test anonymous and unauthorized topic publish rejection. Do not change host firewall or router settings during this task.

- [ ] **Step 4: Audit for secret leakage and remote targets**

Run `git status --short --untracked-files=all` and verify `.env`, password files, broker data/logs, node_modules and build output are ignored. Search tracked source/config using `rg -n "SUPABASE_SERVICE_ROLE_KEY|password_file|mqtt://[^ ]+:[^ ]+@|VITE_.*(SERVICE|PASSWORD|SECRET)" services/mqtt-bridge infra/mqtt web/src web/vite.config.ts`; only variable names and documentation references are permitted, not literal values. Verify no command in the run history used `supabase db reset` without `--local` or targeted the linked hosted project.

- [ ] **Step 5: Shut down local test services cleanly**

Stop the bridge process and run `docker compose -f infra/mqtt/compose.yaml down`. Keep ignored local credentials in place for the user, do not delete them, and leave the Supabase service state unchanged unless the user asks to stop it.

## Spec Coverage Review

- Anonymous/ACL-restricted Mosquitto and separated publisher/subscriber users: Task 3 and Task 7.
- Versioned topics, schema validation, topic-authoritative identity and rejected malformed messages: Tasks 2 and 4.
- Restricted service-role RPCs, source separation, device linkage, `received_at` and idempotent writes: Task 1 and Task 4.
- Gateway status, reconnects, counters, bounded queue and credential-free loopback health: Task 5.
- Local-only end-to-end publishing, unknown-device/greenhouse and malformed-value rejection, duplicate handling and broker-restart recovery: Task 6.
- UI distinction between seed demo rows and MQTT activity, waiting-for-first-message and two-hour stale states: frontend plan Tasks 3 and 6.
- Local port binding, no router/public exposure, no cloud migration and no credentials in frontend: Global Constraints and Task 7.
- No MQTT downlink, actuator action or physical gateway claim: Global Constraints and Tasks 6–7.

## References

- [Mosquitto Authentication Methods](https://mosquitto.org/documentation/authentication-methods/)
- [Mosquitto Configuration Manual](https://mosquitto.org/man/mosquitto-conf-5.html)
- [MQTT.js README](https://github.com/mqttjs/MQTT.js)
- [Supabase Database Functions](https://supabase.com/docs/guides/database/functions)
