# ESP32 Wokwi 仿真设计

## 意图

为运城番茄智慧农业项目增加一份免费的、可在浏览器中运行的 ESP32 固件仿真工程。用户可调整虚拟传感器输入，观察固件读取、组包并发布 MQTT 遥测的过程；Supabase/网页的数据演示仍使用项目已有的“上传并替换模拟数据”功能。

## 已确认的项目事实

- `services/mqtt-bridge/scripts/publish-sample.ts` 当前只向本机 MQTT 发布一次空气温度/湿度样例，并且受 loopback Supabase/MQTT 与显式测试写入开关保护。
- `TelemetryMessageV1` 允许四项核心测量：`air_temperature`、`air_humidity`、`soil_moisture`、`light_intensity`，单位分别为 `°C`、`%`、`%`、`lx`；消息结构是严格校验的。
- MQTT 入库会标记为 `mqtt`；现有 greenhouse simulation API 调用 `replace_demo_simulated_telemetry`，使用 `simulated` 来源，并只替换模拟记录。二者语义不可混用。
- Wokwi 免费共享网关可访问公网，但不能访问用户电脑的 loopback/局域网；私有 IoT Gateway 为付费能力。

## 方案与取舍

1. **推荐：分段验证（本设计）**。Wokwi 独立运行 ESP32 + DHT22 + 可调模拟土壤电位器 + 光敏电阻，并向无凭据的公共测试 MQTT broker 发布带 `SIM-` 身份的遥测；Supabase 和网页继续走现有模拟上传 UI。免费且不改本地 Broker、桥接服务、认证、数据库或现有设备状态。代价是 Wokwi 同一条实时消息不会自动进入本地 Supabase。
2. **付费私有网关**。Wokwi 连接本地 Mosquitto，能做固件到本机 Broker 的端到端联调；需要付费能力，且当前 MQTT ingestion 会把消息记为 `mqtt`，还需另行设计模拟来源映射。
3. **公共 broker 中继**。Wokwi 与开发机分别连接公网 Broker，再通过中继转到本机。消息处于共享公共服务，故障与隐私边界更复杂；并且不能未经设计就把这些数据写成 `mqtt` 或真实在线状态。本阶段不采用。

## 目标

- 在 `simulators/wokwi-esp32/` 提供可复制到 Wokwi 在线编辑器的 ESP32 DevKit 工程文件。
- 固件使用 `Wokwi-GUEST` Wi-Fi、DHT22 和 ADC 输入；每 10 秒发送完整四指标 JSON，含版本、唯一消息编号、UTC 时间、单位和质量。
- 使用 `SIM-ESP32-*` 设备身份，固定测试 greenhouse code `SIM-TOMATO-01`；不发布 gateway status、不使用 `STM32-T01`，不声称实体在线。
- 土壤电位器仅代表可调 ADC 输入；光照 lux 使用演示级线性估算并在 UI/README 中说明非标定值。
- 公共 MQTT 服务仅用于非敏感测试，不配置密码、不发送真实数据、不设置 retained message。
- 以宿主机 C++ 单元测试验证转换、字段、单位和序列化；以 Node 测试验证 Wokwi 线路/部件/依赖文件。
- 文档明确指出 Wokwi 与 Supabase 模拟上传是两条独立路径，并给出本地 Supabase 网页验收步骤。

## 非目标 / 禁止事项

- 不打通 Wokwi 到本地 Supabase；不增加公网中继、端口映射或 MQTT 私有网关。
- 不改 MQTT bridge、topic/schema、Supabase schema/RPC、设备状态语义、认证、前端或真实设备标记。
- 不将公共测试 broker 当作可靠或私有服务；不使用凭据、个人信息或真实温室读数。
- 不把电位器/光敏电阻的演示换算描述成真实传感器标定数据。

## 交付与验收

- Wokwi 项目包含 `sketch.ino`、`diagram.json`、`libraries.txt`、模型头文件、可重复测试和中文 README。
- 主机测试通过：核心四项、单位、ISO UTC 时间、唯一 ID、量程映射、DHT 错误拒绝、JSON buffer 不足拒绝、线路与依赖配置。
- MQTT bridge 回归测试保持通过；未变更 MQTT/DB/Web 生产代码和依赖。
- 由于当前环境无 Wokwi CLI，浏览器中的实际模拟启动列为用户导入后的最终手工验收步骤，不冒称已在线验证。

## 实现选择

- 固件：Arduino C++，ESP32 DevKit C V4；DHT 使用 DHTesp，MQTT 使用 PubSubClient；库通过 Wokwi `libraries.txt` 安装，不新增仓库 Node 依赖。
- 网络：Wokwi 虚拟 Wi-Fi `Wokwi-GUEST` → HiveMQ 公共测试 broker（TCP 1883）；Broker 只接受本设计里的模拟报文。
- 传感器：GPIO 17 接 DHT22；GPIO 33 接土壤模拟电位器；GPIO 32 接光敏电阻 AO。使用 ADC1 引脚以便 Wi-Fi 同时工作。
- 发布：10 秒一次、QoS 0（PubSubClient publish 能力）、retain=false；重连按时间间隔重试，不在失败时报告成功。
