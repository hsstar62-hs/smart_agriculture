# ESP32 Wokwi 仿真实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native, current session). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增免费 Wokwi ESP32 仿真工程，产生带明确 `SIM-` 身份的番茄温室 MQTT 遥测演示，不触碰本地 Supabase/正式 MQTT 入库边界。

**Architecture:** Wokwi Arduino 固件读取 DHT22 与两个 ADC 输入，以纯 C++ 模型进行量程映射和 JSON 序列化，再向公共测试 Broker 发布。现有 greenhouse simulation API 保持为写入 Supabase 的唯一模拟路径；README 将两条路径分开说明。

**Tech Stack:** Wokwi ESP32 DevKit C V4、Arduino C++、DHTesp、PubSubClient、Node `node:test`、宿主机 `g++`。

**Spec:** `docs/superpowers/specs/2026-11-27-esp32-wokwi-simulation-design.md`

## Global Constraints

- Wokwi 免费共享网关不能连接本机/局域网；不通过端口转发或公共 Broker 中继绕过。
- 消息只向 HiveMQ 公共测试 Broker 发送非敏感的模拟值；无凭据、无 retain、QoS 0。
- greenhouse/device 使用 `SIM-TOMATO-01` / `SIM-ESP32-*` 标识，不使用 STM32 设备码，也不发布 gateway status。
- 本地网页/Supabase 数据继续由 `replace_demo_simulated_telemetry` 路径写入并标记 `simulated`；MQTT 入库的 `mqtt` 来源语义不变。
- 不改 `services/mqtt-bridge`、`infra/mqtt`、`supabase`、`web` 的业务代码、认证、数据库或依赖。

## Review Focus

- ADC 输入越界值应夹到合法端点，不能产生越界百分比/lux；Task 1 单测覆盖。
- DHT 返回 NaN 或超量程时不发布不完整的四指标数据；Task 1 单测覆盖。
- 错误/过短 JSON 缓冲不能返回截断报文；Task 1 单测覆盖。
- MQTT 消息固定含四个允许指标、精确单位和 UTC ISO 时间；Task 1 单测覆盖。
- 图中 GPIO 必须与固件常量和部件接线一致；Task 2 项目结构测试覆盖。
- 文档不能暗示 Wokwi 公网消息写入 Supabase或表示真机在线；Task 3 手工检查。

---

### Task 1: 先测试再实现遥测模型

**Files:**
- Create: `simulators/wokwi-esp32/src/telemetry_model.h`
- Create: `simulators/wokwi-esp32/tests/telemetry_model.test.mjs`
- Create: `simulators/wokwi-esp32/tests/telemetry_model_fixture.cpp`
- Create: `simulators/wokwi-esp32/tests/run.sh`

**Interfaces:**
- Produces `SensorSample`, `Measurement`, `soilMoisturePercentFromAdc(int)`, `estimatedLightLuxFromAdc(int)`, `makeMeasurements(const SensorSample&, Measurement[4])`, `buildTelemetryJson(..., char*, size_t)`.
- C++ test fixture compiles against only the standard library; no Arduino/Wokwi dependencies.

- [x] **Step 1: 写宿主测试**：Node `node:test` 调用 `g++` 编译 fixture，运行后解析 JSON 并校验 metric 集合、单位、时间戳、消息 ID、映射边界、DHT 无效值与 buffer 不足。
- [x] **Step 2: 确认 RED**：运行 `simulators/wokwi-esp32/tests/run.sh`；预期编译因 `telemetry_model.h` 尚不存在而失败。
- [x] **Step 3: 最小实现**：实现纯标准 C++ 量程映射、输入范围校验及 schema v1 JSON 序列化；lux 仅作 0–50000 lx 演示线性估算。
- [x] **Step 4: 确认 GREEN**：同一测试命令应通过，JSON 可由 Node 原生解析，所有 4 项指标且单位精确。

### Task 2: 构建 Wokwi ESP32 固件和电路

**Files:**
- Create: `simulators/wokwi-esp32/sketch.ino`
- Create: `simulators/wokwi-esp32/diagram.json`
- Create: `simulators/wokwi-esp32/libraries.txt`
- Create: `simulators/wokwi-esp32/tests/wokwi_project.test.mjs`

**Interfaces:**
- Consumes: Task 1 遥测模型的 mapping/validation/JSON 接口。
- Produces: 可复制到 Wokwi 网页编辑器的在线固件工程。

- [x] **Step 1: 写结构测试**：检查 diagram JSON 可解析、包含 ESP32/DHT22/电位器/光敏电阻、接线与 GPIO 常量匹配，`libraries.txt` 引用 DHTesp/PubSubClient，固件使用公共 Broker 与 Wokwi Guest 网络。
- [x] **Step 2: 确认 RED**：运行 `node --test simulators/wokwi-esp32/tests/wokwi_project.test.mjs`；预期在项目文件缺失处失败。
- [x] **Step 3: 实现固件与电路**：接线 GPIO17/33/32；10 秒采样；NTP UTC 时间；无效 DHT 样本跳过；唯一 `SIM-ESP32-*` topic/device identity；QoS 0、不 retain；有界间隔 Wi-Fi/MQTT 重连；串口仅输出报文与状态，不输出秘密。
- [x] **Step 4: 确认 GREEN**：结构测试和 Task 1 测试通过；`JSON.parse` 通过固件模型产生的样例消息。

### Task 3: 编写使用说明并回归安全边界

**Files:**
- Create: `simulators/wokwi-esp32/README.md`
- Test: `simulators/wokwi-esp32/tests/*.test.mjs`
- Test: `services/mqtt-bridge` existing test suite (regression only)

**Interfaces:**
- Consumes: Wokwi files and all prior test results.
- Produces: Chinese Wokwi 导入、调节传感器、观察 MQTT、项目 Supabase 单独验收和停止说明。

- [x] **Step 1: 写 README**：说明免费版与公网限制、测试 Broker 的公开/不可靠属性、模拟字段和非标定换算、与 Supabase 路径分离；给出用户在 Wokwi 创建 ESP32 项目并放入工程文件的步骤。
- [x] **Step 2: 回归**：运行 `simulators/wokwi-esp32/tests/run.sh` 和 `npm --prefix services/mqtt-bridge test`；本项目测试通过、bridge 测试 0 failures（1 项本地集成测试按设计跳过）。
- [x] **Step 3: 范围检查**：确认本任务只新增 simulator/docs 文件，git diff 不含 web、Supabase、MQTT bridge/infra 逻辑改动；记录 Wokwi 在线执行未在当前环境完成，留给用户按 README 验收。

### Task 4: 接入 VS Code Wokwi 插件与本地固件构建

**Files:**
- Rename: `simulators/wokwi-esp32/sketch.ino` → `simulators/wokwi-esp32/wokwi-esp32.ino`（Arduino sketch 主文件需与目录同名）
- Create: `simulators/wokwi-esp32/wokwi.toml`
- Create: `simulators/wokwi-esp32/build.sh`
- Create: `simulators/wokwi-esp32/.gitignore`
- Modify: `simulators/wokwi-esp32/README.md`, `simulators/wokwi-esp32/tests/wokwi_project.test.mjs`

**Interfaces:**
- Wokwi VS Code 插件从 `wokwi.toml` 读取 `build/wokwi-esp32.ino.bin` 与 `build/wokwi-esp32.ino.elf`。
- Arduino CLI 使用 `esp32:esp32:esp32` 编译目录主草图；`build.sh` 把产物放入被忽略的 `build/`。
- VS Code 插件 License 授权由用户在命令面板完成；不将 CLI token 写入工程或请求用户在聊天中提供凭据。

- [x] **Step 1: 写失败测试**：要求同名主草图、Wokwi 固件/ELF 路径、ESP32 FQBN、构建忽略规则。
- [x] **Step 2: 确认 RED**：新增断言后运行 Wokwi 项目测试；因主草图重命名及配置/构建文件缺失而失败。
- [x] **Step 3: 实现本地构建接入**：重命名草图；新增 `wokwi.toml`、可复现 `build.sh` 与局部 `/build/` 忽略；更新 README 的 VS Code 流程及库管理器命名差异。
- [x] **Step 4: 安装并真实编译**：Arduino CLI 安装到用户本地目录，安装官方 ESP32 core 与 DHTesp/PubSubClient 依赖，执行构建脚本产出 `.bin` 和 `.elf`。
- [x] **Step 5: 最终回归**：模拟器测试通过；Wokwi CLI lint 0 errors、1 条关于 `board-esp32-devkit-c-v4` 未文档化的 informational finding；记录实际 Wokwi 在线插件授权与启动仍需用户完成。
