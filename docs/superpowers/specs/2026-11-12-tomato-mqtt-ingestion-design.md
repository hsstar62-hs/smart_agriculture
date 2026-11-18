# 运城番茄智慧农业 MQTT 接入设计

**状态：** 当前按本机模拟闭环执行；LAN 与真机阶段待另行确认
**日期：** 2026-11-12

## 目标

为山西运城番茄项目准备一个本机 MQTT 模拟接入端口，使模拟发布器向 MQTT Broker 发布网关状态和 STM32 采集节点遥测，由服务端桥接程序校验消息并写入本地 Supabase。当前先完成本机闭环；项目 LAN 接入和真实 ZigBee 网关另设阶段，在现场网络与安全条件确认后再实施。

## 现状与边界

- 当前 Supabase schema 已有温室、设备、读数和告警表；设备编号包含 `GW-01`、`STM32-T01`、`STM32-T02`、`STM32-T03`。
- `sensor_readings` 有指标、单位、质量检查和唯一键 `(device_id, metric, recorded_at)`；可用于幂等避免重复遥测。
- STM32 节点通过 ZigBee 向边缘网关汇报；只有网关需要运行 MQTT 客户端。传感节点不直接连接 Supabase，也不各自保存云端凭据。
- 前端浏览器不直接连接 Broker；Supabase 服务密钥、数据库连接字符串和 MQTT 密码均不得进入 `VITE_*` 环境变量、前端构建产物或版本库。
- 当前阶段仅部署本机回环地址，不执行云端数据库迁移、不连接真实网关、不改路由器或发布公网端口。

## 架构

```text
STM32 采集节点 --ZigBee--> ZigBee 边缘网关
                              |
                              | MQTT publish :1883 (当前仅本机模拟；LAN 为后续阶段)
                              v
                    Mosquitto Broker
                              |
                              | MQTT subscribe (内网)
                              v
                 Node.js/TypeScript Bridge
                     |                 |
                     |                 +--> 仅本机健康接口 /healthz
                     v
          Supabase 服务端写入层 / RPC
                     |
                     v
        devices / sensor_readings / alarms
                     |
                     v
             React 运维前端只读展示
```

- Broker 暂定 Mosquitto，监听 TCP 1883。桥接程序和 Broker 在同一开发主机/局域网服务机运行。
- Node.js/TypeScript 桥接程序是唯一 MQTT 到 Supabase 的写入边界；订阅后校验 topic、设备登记和 payload，再写入数据库。
- 前端 `/ops/integrations/mqtt` 可通过开发服务代理读取桥接程序的 `/healthz`。健康接口只返回连接状态、运行时间、最后消息时间及计数，不返回凭据。
- 1883 不是 HTTP 端口，也不是 Supabase Edge Function 端口；Supabase 本身不提供 MQTT Broker。

## 网络与凭据安全

- 禁止匿名 MQTT。给网关发布者和桥接订阅者配置不同用户名/密码，ACL 仅允许各自需要的 topic；凭据放在本机忽略的配置文件/环境变量中，权限限制为运行服务账号可读。
- MQTT 1883 不加密传输用户名、密码及消息，因此当前 Broker 固定只绑定 `127.0.0.1`，不允许 LAN 地址覆盖；禁止路由器端口转发和公网开放。
- 项目 LAN 与真机连接属于后续单独确认的部署阶段，实施前需确认主机 LAN IP、设备网段、来源防火墙策略，并完成 TLS、凭据轮换和网络隔离评估；当前不改防火墙或网络接口绑定。
- 桥接程序使用 `SUPABASE_URL` 和服务端专用密钥（初期为 `SUPABASE_SERVICE_ROLE_KEY`，若实现采用专用受限 DB 身份则以其替代），只放在服务端环境中。密钥不打印日志、不提交版本库、不传给浏览器或网关。桥接程序调用窄范围的 telemetry ingest 写入函数；该函数只执行校验后的设备状态更新和读数 upsert。
- Supabase 管理密钥的权限范围很大；即使入口 RPC 很窄，密钥泄露仍可能绕过 RLS。因此仅用于本机服务端，环境文件须忽略并限制读取，且不与前端共用。部署到共享/生产环境前另行评审受限写入身份、TLS 和密钥轮换。

## MQTT topic 合同

采用版本化、按温室和设备分区的主题：

- 节点遥测：`yc/tomato/v1/greenhouses/YC-TOMATO-01/devices/STM32-T01/telemetry`
- 网关状态：`yc/tomato/v1/greenhouses/YC-TOMATO-01/gateways/GW-01/status`

设备编号从 topic 提取并在 Supabase 登记表中解析；payload 内即使带有设备编号，也不能以 payload 覆盖 topic 身份。桥接程序验证设备属于指定温室，传感节点与 `GW-01` 的网关关联符合登记关系。

遥测 payload：

```json
{
  "schema_version": 1,
  "message_id": "GW-01-2026-11-12T08:30:00Z-001",
  "recorded_at": "2026-11-12T08:30:00Z",
  "measurements": [
    { "metric": "air_temperature", "value": 24.6, "unit": "°C", "quality": "good" },
    { "metric": "air_humidity", "value": 67.2, "unit": "%", "quality": "good" }
  ]
}
```

- `recorded_at` 是设备采样时间，必须是包含时区的 ISO 8601 时间；数据库接收时间由服务端生成。
- `metric`、`unit` 和 `quality` 只接受 schema 已定义的值，数值必须是有限数；非法或缺字段的消息拒绝整包并记录不含密码的原因/计数。
- 业务安全阈值和作物告警规则仍由项目另行确认；MQTT 输入不自动产生执行器动作，也不凭空推导农业阈值告警。
- 网关状态消息包含 `schema_version`、`gateway_code`、`reported_at` 和状态值。topic 中的网关代码与登记表不一致时拒绝更新。

## 入库与故障处理

1. 桥接程序建立 MQTT 会话并订阅登记温室的节点遥测和网关状态 topic。
2. 收到消息后先检查来源 ACL/会话、topic 结构、版本、设备关联、字段类型、单位和时间格式；未知 topic/设备、过期版本和畸形 JSON 均拒绝，不写入业务表。
3. 对每个读数按设备、指标和采样时间做幂等 upsert；相同键的重发不产生重复记录。`received_at` 由服务端赋值。
4. 有效消息更新对应设备的 `last_seen_at` 和 `status`；网关心跳只更新网关，不冒充节点传感读数。MQTT 断线时保留最后时间并在界面显示桥接断开/数据陈旧；自动重连后恢复订阅。
5. 不把密码、服务密钥或完整敏感环境变量写入日志。记录拒绝原因、消息计数、设备标识和时间，便于联调且避免日志泄露。
6. 数据库暂时不可用时，不确认消息为成功；按有限重试/持久会话策略处理，避免无限内存堆积。具体 QoS、保留消息和缓存上限在实现计划中明确。

## 本地运行与端口

- 提供本地 Mosquitto 配置和 Compose/服务启动方式，将 `1883/tcp` 固定绑定到本机 `127.0.0.1`，只用于模拟器验收；桥接健康 API 仅监听 `127.0.0.1:1880`，不作为硬件接入端口开放。
- 当前不支持 LAN 地址覆盖。未来 LAN 部署需单独评审主机网卡、防火墙来源范围与 TLS；不得依赖 Docker 全接口端口映射或配置公网转发。
- 无实体网关时使用本机模拟 MQTT 发布器验证 topic、schema、拒绝路径和 Supabase 写入。模拟器写入仅使用本地 Supabase；不得把测试遥测误标成真机数据或自动上传托管项目。
- 实际网关接入前，现场确认主机 LAN IP、网关所在网段、端口可达性和网关 MQTT 客户端能力；缺这些信息时系统保持等待状态，不猜测地址或凭据。

## 测试与验收

1. Mosquitto 在本机启动，匿名连接失败；合法发布账号能发布授权 topic，不能发布其他温室/系统 topic；订阅账号只读所需遥测。
2. 桥接服务连接 Broker、订阅成功；`/healthz` 返回 Broker 连接状态和最后消息时间，但不返回任何凭据。
3. 有效模拟 payload 能写入本地 Supabase 的对应设备读数，并更新 `last_seen_at`；主题中的设备/温室映射正确。
4. 畸形 JSON、未知设备、错误温室、非法指标/单位、非有限数、时间格式错误和未授权主题均被拒绝且不会写入业务表。
5. 重发相同设备/指标/采样时间不会增加重复读数；Broker 重启后桥接程序能重连并恢复订阅。
6. 仪表板能区分桥接断开、等待首条真实遥测、数据陈旧和有新数据；演示数据不会显示成 MQTT 实时连接。
7. 当前 `1883` 仅在本机 `127.0.0.1` 可访问且未配置公网转发；前端 bundle 和 Git diff 均无 MQTT 密码、Supabase 服务密钥或数据库密码。
8. 运行桥接单元/集成测试、前端测试及构建；完整链路只针对本地 Supabase 做验收。

## 范围外与后续门槛

- 本阶段不连接实体 ZigBee 网关，不对外部网络或互联网开放 MQTT。
- 不执行托管 Supabase 迁移、云端写入、网页发布、DNS/路由器改动。
- 不实现设备下行命令、执行器控制、远程固件升级、设备自动注册或 MQTT 公网服务。
- 真机/生产部署前需另行确认网关 LAN 地址与 topic 能力、TLS/凭据管理、数据保留与备份、断网缓存策略、时钟同步、告警阈值及运维监控。

## 参考

- [Eclipse Mosquitto 身份验证与访问控制](https://mosquitto.org/documentation/authentication-methods/)
- [MQTT.js](https://github.com/mqttjs/MQTT.js)
- [Supabase Edge Functions](https://supabase.com/docs/guides/functions)
