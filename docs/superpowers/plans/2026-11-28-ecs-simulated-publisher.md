# ECS 常驻模拟遥测发布器实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在阿里云 ECS 上常驻生成番茄温室模拟 MQTT 数据并写入 Supabase，电脑关机后仍可持续演示。

**Architecture:** 在现有 `services/wokwi-ingest` 内增加单独的 MQTT 模拟发布进程，继续使用固定 HiveMQ demo topic；接收仍由当前进程通过受限 RPC 负责。两个 systemd 单元分开守护，并提供只向出站发起连接的 ECS 部署说明。

**Tech Stack:** Node.js 22、TypeScript、MQTT.js 5、systemd、Supabase CLI/数据库现有 RPC。

**Spec:** `docs/superpowers/specs/2026-11-28-ecs-simulated-publisher-design.md`

## Global Constraints

- 仅写 `SIM-ESP32-01` 的四项模拟指标；不修改 STM32、ZigBee、`GW-01` 或正式 MQTT 桥接逻辑。
- 固定 HiveMQ demo topic；消息 schema、UTC 时间戳、ID 格式必须通过现有解析器校验。
- 至少 10 秒一个批次；不可通过高频重试绕过数据库写入限速。
- Wokwi 发布器默认关闭；必须显式启用后才可向公共 Broker 发布。
- 保持模拟源标记；日志不得输出密钥或完整报文。
- 远端清理已核验为 demo + simulated + 超过 10 天；此次不执行云端 SQL/迁移。
- 不创建/提交任何 Supabase 密钥；ECS 密钥只存在权限受限的外部环境文件。
- 只提交本计划列出的文件；不覆盖或混入原工作区的其他改动。

## Review Focus

- 两个发布器同时运行导致同时间戳/读数冲突：确定性消息在重复时间戳下完全相同，部署文档明确关闭本地 Wokwi。
- 恶意或误配置导致自动向公共 Broker 发布：无显式启用标志时启动失败，topic/broker/身份不可从环境覆盖。
- 日期边界、重启或低于 5 秒的重试产生数据库拒绝：按 10 秒节拍发布，不自行做高频重试，交由现有 receiver 有界重试。
- systemd 运行账户或环境文件权限配置不正确：单元使用专用非 root 用户，部署说明限定文件所有者和权限。
- 公共 MQTT 失联后服务状态误报：发布端日志明确区分连接、成功发布、未连接跳过；接收端维持现有状态处理。

---

### Task 1: 确定性模拟消息生成器与 MQTT 发布器

**Files:**
- Create: `services/wokwi-ingest/src/simulatorPublisher.ts`
- Test: `services/wokwi-ingest/src/simulatorPublisher.test.ts`
- Modify: `services/wokwi-ingest/package.json`

**Interfaces:**
- `createSimulatedTelemetry(now: Date): WokwiTelemetry`：生成严格匹配现有固件 schema 的四项报文，值仅依赖整秒时间，范围符合现有解析器。
- `loadSimulatorPublisherConfig(environment)`：仅当 `WOKWI_SIMULATOR_PUBLISHER_ENABLED=true` 时允许启动；周期固定 10 秒，broker/topic 不可配置。
- `startSimulatorPublisher(config, options)`：连接固定 Broker，立即及每 10 秒发布 QoS 0、retain=false 的报文，并支持关闭。

- [x] **Step 1: 先写失败测试**，覆盖正确指标/单位与 ID 时间匹配、有界且同秒确定性、默认关闭、MQTT 发布选项/固定 topic、未连接不发布及关闭清理定时器。
- [x] **Step 2: 运行测试确认 RED**：`npm --prefix services/wokwi-ingest test -- src/simulatorPublisher.test.ts`；新模块不存在时按预期失败。
- [x] **Step 3: 编写最小实现**，使用既有 `WOKWI_TOPIC` 与类型；数值函数需时间确定且在物理量允许范围内。
- [x] **Step 4: 构建并运行服务测试**：`npm --prefix services/wokwi-ingest run build && npm --prefix services/wokwi-ingest test`；全部通过。

### Task 2: systemd 与 ECS 部署说明

**Files:**
- Create: `deploy/systemd/tomato-wokwi-ingest.service`
- Create: `deploy/systemd/tomato-wokwi-simulator.service`
- Create: `docs/deployment/alibaba-cloud-ecs-wokwi-demo.md`
- Modify: `services/wokwi-ingest/README.md`
- Modify: `simulators/wokwi-esp32/README.md`

**Interfaces:**
- 接收单元读取 `/etc/tomato-wokwi-ingest/cloud.env`，运行 `dist/src/main.js`。
- 发布单元显式设置 `WOKWI_SIMULATOR_PUBLISHER_ENABLED=true`，运行 `dist/src/simulatorPublisher.js`。
- 部署手册从 GitHub feature branch 检出代码，使用 `npm ci` 和 build，创建专用运行账户和仅 root/服务组可读的环境文件，配置并启用两项 systemd 服务，提供查看/停止/重启命令。

- [x] **Step 1: 增加两个 systemd 单元**，设置专用非 root 用户、固定工作目录、异常重启、SIGTERM 宽限与 systemd sandboxing；仅接收单元含 Supabase 环境文件。
- [x] **Step 2: 编写 ECS runbook**，解释无需入站端口、仅需出站 443/1883、密钥从未进 Git/命令行、必须停止本地 Wokwi、数据库 10 天清理已在云端生效且无需 db push。
- [x] **Step 3: 更新两个 README**，说明 ECS 模拟器与 VS Code Wokwi 二选一、数据仍为模拟值。
- [x] **Step 4: 验证部署文件与文档**：运行服务测试/build、敏感词扫描（确保无真实 key），审阅 `git diff --check`，并通过 `systemd-analyze verify`。

### Task 3: 对齐 10 天清理迁移历史

**Files:**
- Create: `supabase/migrations/20261128000000_schedule_demo_telemetry_cleanup.sql`
- Modify: `supabase/local/simulated_telemetry_cleanup.sql`
- Modify: `supabase/tests/tomato_simulated_telemetry_cleanup_test.sql`

**Interfaces:**
- 迁移替换 `tomato-simulated-telemetry-cleanup` cron job，时间为每日 `03:17 UTC`，删除范围必须精确匹配 `is_demo=true AND ingest_source='simulated' AND recorded_at < now()-10 days`。
- 此迁移版本已在远端账本中；本任务只补齐源文件与本地测试，**不运行 remote db push**。

- [x] **Step 1: 修改断言先覆盖 10 天规则**，并验证 seed/mqtt 数据、10 天内模拟数据均保留。
- [x] **Step 2: 在本地 Supabase 执行定向数据库测试**；当前本地数据库已含 10 天规则，因此测试直接通过，没有执行重置。
- [x] **Step 3: 添加与云端已核验命令一致的迁移和本地 cron SQL**。
- [x] **Step 4: 执行定向数据库测试**：`npm exec -- supabase test db supabase/tests/tomato_simulated_telemetry_cleanup_test.sql`；10 项通过；再次只读查询 remote cron job 确认仍为 10 天。

### Task 4: 总体验证与发布

- [x] **Step 1:** `npm --prefix services/wokwi-ingest run build && npm --prefix services/wokwi-ingest test`。
- [x] **Step 2:** 确认环境文件路径被 Git 忽略、systemd 文件无密钥、`git diff --check` 无问题。
- [ ] **Step 3:** 复核计划内文件的完整差异，提交到 `codex/ecs-simulated-publisher` 并推送该分支；不改写/强推 `master`。
- [ ] **Step 4:** 提供 ECS 命令，由用户在已授权的 Workbench 中执行；核实日志并通过网页/只读 Supabase 查询确认模拟读数持续刷新。
