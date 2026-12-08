# ECS 常驻模拟遥测发布器设计

## 意图

让课堂演示中的番茄温室模拟读数在个人电脑关机后仍能继续进入 Supabase。阿里云 ECS 承担模拟 MQTT 发布与 Supabase 接收两个常驻进程；数据始终标记为 `simulated`，不是实体 ESP32 或真实温室读数。

## 当前系统与约束

- `services/wokwi-ingest` 已连接 HiveMQ 公共 Broker，严格订阅固定 Wokwi 主题，并通过专用 RPC 写入 `SIM-ESP32-01`，不会修改 STM32、ZigBee 设备或网关。
- 固件每 10 秒向同一主题发布。ECS 发布器也将使用该主题，因此启用 ECS 发布器前必须停止 VS Code/Wokwi 中的本地仿真，避免双来源争用同一模拟身份。
- Supabase 远端迁移账本已只读核对；`tomato-simulated-telemetry-cleanup` 任务每日运行，仅删除演示温室中 `ingest_source = 'simulated'` 且早于 10 天的读数。此次部署不执行云端数据库迁移。
- 公共 HiveMQ 仅用于非敏感课堂演示，不得承载真实读数、凭据或个人数据。ECS 需要出站访问 TCP 1883 与 HTTPS 443；不需要向公网开放入站 MQTT、数据库或应用端口。
- `service_role` 凭据只存在 ECS 权限受限的环境文件中，不能放入仓库、固件、命令参数或聊天内容。

## 目标与非目标

目标：新增确定性、每 10 秒生成四指标模拟消息的 MQTT 发布器；与现有接收器分为两个 systemd 单元，支持开机自启、异常重启和日志查看；提供 ECS 安装运行手册；把已生效的 10 天清理迁移纳入版本库，保持远端迁移历史可复现。

非目标：不新增真实设备连接、不改 Supabase 表/RPC/告警业务、不改变 MQTT 桥接服务、不重做前端、不开放公网入站端口、不对 Supabase 执行迁移或数据清理。

## 方案比较与决定

1. ECS 模拟发布器 + 现有独立接收器，二者通过当前 HiveMQ 固定主题衔接（采用）。保留已实现并测试的接收链路；两项职责分开，systemd 可分别查看日志与重启。
2. 让接收器自己生成并直接写数据库。进程更少，但绕过 MQTT，无法演示项目既定的 MQTT 数据路径。
3. 继续依赖本机 Wokwi。无需增加服务，但电脑关机后仿真停止，不满足目标。

模拟数值采用有界、按时间确定的函数生成，保证同一时间戳重启重投时的四项数据完全一致，符合接收器的幂等规则及数据库至少 5 秒的写入间隔。发布器显式启用，默认拒绝发布；消息使用 QoS 0、`retain=false`，日志不打印原始报文。

## 部署形态

```text
ECS systemd: tomato-wokwi-simulator
  └─ 每 10 秒生成四项模拟值 → HiveMQ 公共 Broker (固定 demo topic)
                                       │
ECS systemd: tomato-wokwi-ingest      │ 订阅
  └─ 校验报文 → 专用 Supabase RPC ←───┘
       └─ 仅写 SIM-ESP32-01；source=simulated

Supabase cron：每日清理仅限 demo + simulated + 超过 10 天
```

两个单元使用独立 systemd 配置；接收器环境文件仅供服务进程读取。默认代码目录为 `/opt/smart-agriculture`，专用运行用户为 `tomato-iot`。停止方式为停止并禁用两个单元；停用前不自动删除数据库记录。

## 风险与操作说明

- 公共 Broker 是共享服务，可能暂时不可用或被第三方干扰；这仅是演示链路，不作生产保证。
- ECS 发布器运行期间，不能同时启动本地 Wokwi 固件发布同一身份/主题。
- systemd `Restart=always` 在服务器重启后恢复服务；ECS 必须保持运行，且出站流量/实例费用由云厂商计费。
- 不改动任何数据库迁移。10 天清理规则已在云端核实；本次只补齐仓库中的对应迁移文件和测试。
