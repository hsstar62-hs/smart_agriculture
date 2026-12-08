# 运城番茄温室 ESP32 在线仿真

这是一个独立的 Wokwi ESP32 仿真工程，用来演示“传感器读取 → 数据校验与组包 → MQTT 发布”。它不代表真实温室、真实设备在线或真实传感器标定结果。

> **数据边界：** Wokwi 使用 `Wokwi-GUEST` 虚拟网络，并把演示报文发到 HiveMQ 公共测试 Broker。它不会连接开发机的本地 Broker、项目 MQTT 桥接服务或 Supabase，也不会写入项目数据库。不要在公共 Broker 上发送真实温室数据、个人信息、凭据或其他敏感内容。

## 仿真内容

| 输入 | ESP32 引脚 | 用途 | 数据说明 |
| --- | --- | --- | --- |
| DHT22 | GPIO 17 | 空气温度、空气湿度 | Wokwi 传感器模拟值 |
| 电位器 | GPIO 33 / ADC1 | 土壤湿度相对演示值 | 按电位器行程映射为 0–100%；不是经基质标定的体积含水率 |
| 光敏电阻 AO | GPIO 32 / ADC1 | 光照估算值 | 按 Wokwi 默认 LDR 参数（RL10=50 kΩ、γ=0.7）和 10 kΩ 分压器非线性估算，限幅 0–100000 lx；未经照度计标定 |

固件每 10 秒尝试发布一条完整的四指标消息，使用 UTC 时间及 `SIM-TOMATO-01` / `SIM-ESP32-01` 标识。DHT22 读数或 NTP 时间无效时会跳过该次上报。MQTT 使用无账号的公共测试服务、QoS 0 和 `retain=false`，不发送网关状态。

测试主题：

```text
wokwi-demo/yc-tomato/SIM-TOMATO-01/devices/SIM-ESP32-01/telemetry
```

该主题刻意不采用项目本地桥接服务订阅的生产主题，因此这个演示不会被误认为本地项目设备数据。

## VS Code 本地工程运行（推荐）

本目录已包含 VS Code Wokwi 插件需要的 `diagram.json`、`wokwi.toml` 和 Arduino CLI 构建脚本。Arduino CLI 先生成固件，Wokwi 插件再读取 `.bin` 与 `.elf` 启动仿真。

首次准备 Arduino CLI 时，在终端配置 Espressif 官方板卡索引、安装 ESP32 核心和工程依赖库：

```bash
arduino-cli config add board_manager.additional_urls https://espressif.github.io/arduino-esp32/package_esp32_index.json
arduino-cli core update-index
arduino-cli core install esp32:esp32@4.0.0
arduino-cli lib install "DHT sensor library for ESPx@1.19.0"
arduino-cli lib install PubSubClient@2.8
```

Arduino CLI 库目录中 DHTesp 的包名是 `DHT sensor library for ESPx`，但头文件仍是 `DHTesp.h`；Wokwi 网页编辑器使用的 `libraries.txt` 则写 `DHTesp`。如果你的 Arduino CLI 配置已经包含 Espressif URL，不要重复添加。之后每次修改固件后，在仓库根目录运行：

```bash
bash simulators/wokwi-esp32/build.sh
```

然后在 VS Code 中打开 `simulators/wokwi-esp32/` 文件夹，首次使用插件时在命令面板执行 **Wokwi: Request a new License** 并按浏览器提示授权；授权后运行 **Wokwi: Start Simulator**。插件的 License 流程与 Wokwi CLI token 无关。编译输出放在本目录的 `build/`，不会提交到 Git。

## Wokwi 网页编辑器运行

1. 打开 [Wokwi ESP32 Simulator](https://wokwi.com/projects/new/esp32)，创建 ESP32 项目。
2. 用本目录的 `wokwi-esp32.ino` 替换默认草图，用 `diagram.json` 替换默认电路图。
3. 在代码编辑器的文件菜单中添加 `libraries.txt`，以及 `src/telemetry_model.h`；把本目录中同名文件的内容分别粘贴进去。头文件路径需要保留为 `src/telemetry_model.h`，因为草图通过该路径引用。
4. 点击 **Start Simulation**，打开 Serial Monitor。串口会显示模拟网络/MQTT状态、发布成功或失败，以及模拟 JSON；不要把串口提示理解为项目网关或真实设备状态。
5. 在 DHT22、光敏电阻和电位器部件上调整输入，观察后续上报内容。采样周期为 10 秒。
6. 完成后点击 **Stop Simulation**。

若编辑器不接受带目录的 `src/telemetry_model.h` 文件名，可将头文件放到项目根目录并把 `wokwi-esp32.ino` 中的 `#include "src/telemetry_model.h"` 改为 `#include "telemetry_model.h"`；两者只需路径一致即可。

## Wokwi → Supabase 专用模拟链路

固件发布到 HiveMQ 公共测试 Broker 后，可由独立的 `services/wokwi-ingest` 接收器校验并写入 Supabase。它只写入番茄示范温室内未放置的 `SIM-ESP32-01` 节点；数据来源和设备状态明确标记为 `simulated`，不改动 ZigBee/STM32 节点、`GW-01` 或正式 MQTT 桥接逻辑。

如果需要在电脑关机后继续演示，可以让阿里云 ECS 上的确定性模拟发布器代替本地 Wokwi 发布。两者使用同一 MQTT 身份和主题，必须二选一；启用 ECS 服务前先在 VS Code 停止 Wokwi 仿真。ECS 模拟器也不是实体 ESP32 读数，部署步骤见 [`阿里云 ECS 常驻模拟数据演示`](../../docs/deployment/alibaba-cloud-ecs-wokwi-demo.md)。

首次必须按“云端预检/部署 → 云端启动与读回验证 → 本地启动与读回验证”的顺序进行。云端迁移记录无法读取、存在未审阅迁移或模拟数据 10 天清理边界未核实前，不要启动云端接收器。具体密钥配置、启动命令和验证步骤见 [`services/wokwi-ingest/README.md`](../../services/wokwi-ingest/README.md)。`service_role` 密钥只放在被 Git 忽略的接收器 `.env.cloud` / `.env.local` 文件中，不能放到固件或 Wokwi 网站代码中。

公共 Broker 是共享的临时测试服务，数据可能被他人读取或仿冒；这条路径只用于非敏感的模拟数据演示，不能作为真实设备或生产链路。

免费 Wokwi 共享网络不能访问电脑的 loopback 或局域网地址，所以不要把 `127.0.0.1`、本地 Supabase 地址或本地 Mosquitto 地址填入固件，也不要通过端口映射或公共 Broker 中继把消息绕回本地项目。若以后需要真正的 Wokwi → 本地数据库端到端链路，应单独设计安全的模拟来源接入方案，再实现和验收。

公共 MQTT Broker 是共享的临时测试服务，不保证可用性、隐私或数据留存。不要订阅或依赖其他用户的主题，也不要在此发布真实业务数据。更多限制见 [Wokwi ESP32 Wi-Fi 说明](https://docs.wokwi.com/guides/esp32-wifi)、[Wokwi 套餐说明](https://wokwi.com/pricing) 和 [HiveMQ 公共测试 Broker 说明](https://www.hivemq.com/mqtt/public-mqtt-broker/)。

## 本地自动化测试

在仓库根目录运行：

```bash
bash simulators/wokwi-esp32/tests/run.sh
```

测试使用本机 `g++` 和 Node.js，不需要 Arduino/Wokwi CLI、项目密钥或真实设备。它覆盖四指标 JSON、单位、UTC 时间、无效传感器输入、ADC 越界、缓冲区不足，以及电路图接线、固件配置和 Wokwi 构建路径一致性。

实际 Wokwi 仿真、部件交互和公共 Broker 连接仍需在 VS Code 插件或 Wokwi 网页编辑器中手工启动和确认。
