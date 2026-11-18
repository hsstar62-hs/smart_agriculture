# 本地 MQTT 桥接服务

本目录的 Broker、桥接服务和模拟数据仅供本机验证。当前跳过图片/照片素材；运维网页以真实设备状态和数据为主。测试遥测会写入本地 Supabase，并标记为 `ingest_source = 'mqtt'`，不代表真机已经接入。

## 准备

需要 Node.js 22+、Docker Compose 和本地 Supabase CLI。不要把 service role key 或 MQTT 密码写入 `web/.env*`、前端代码或版本库。

1. 从项目根目录启动本地 Supabase：

   ```bash
   npm exec -- supabase start
   ```

2. 如需重新建立本地数据库，再单独执行 `npm exec -- supabase db reset --local`。此操作会重置本机 Supabase 数据，不会操作托管项目。

3. 从本地 CLI 状态安全生成被忽略的桥接环境文件：

   ```bash
   npm --prefix services/mqtt-bridge run configure:local-env
   ```

   命令不会打印 key，文件权限为 `0600`。它默认关闭测试写入。若文件已存在，命令会拒绝覆盖。

4. 创建 Broker 密码文件：

   ```bash
   npm --prefix services/mqtt-bridge run mqtt:init
   ```

   按提示分别为 `gateway` 和 `bridge` 输入两组不同的密码。密码输入不回显。密码文件权限为 `0640`：你的账号可管理，Mosquitto 组可读取。随后在被忽略且权限为 `0600` 的 `services/mqtt-bridge/.env` 中，把 `MQTT_PASSWORD` 和 `MQTT_GATEWAY_PASSWORD` 分别填成对应值。不要把密码写入命令参数或聊天记录。

5. 在项目根目录以 loopback 地址启动 Broker：

   ```bash
   docker compose -f infra/mqtt/compose.yaml up -d
   ```

## 启动和验收

单独运行桥接服务：

```bash
npm --prefix services/mqtt-bridge run build
npm --prefix services/mqtt-bridge start
```

健康检查只绑定 `127.0.0.1:1880/healthz`。要执行一次完整的本地 MQTT -> Bridge -> Supabase 验收，在另一个终端显式允许测试写入：

```bash
MQTT_ALLOW_TEST_WRITE=true npm --prefix services/mqtt-bridge run test:integration
```

集成命令会启动临时桥接进程、发出带唯一时间戳的番茄传感器模拟数据，核对去重、网关/节点状态和无效消息拒绝，最后关闭自己启动的桥接进程。它不重置数据库、不启动或删除 Broker，也不会连接托管 Supabase。模拟记录会留在本地数据库中。

需要单独发布一组样例时：

```bash
MQTT_ALLOW_TEST_WRITE=true npm --prefix services/mqtt-bridge run publish:sample
```

网页由 Vite 代理 `/api/mqtt/healthz` 到 loopback 健康接口；浏览器不会连接 MQTT TCP 1883。桥接服务未运行时，页面应显示“未知/未连接”。

## 停止与边界

- 用 `Ctrl+C` 停止手动启动的桥接进程。
- 停止 Broker：`docker compose -f infra/mqtt/compose.yaml down`。
- 本地 Supabase 不会被上述命令停止；本机密钥、Broker 密码和数据目录会保留。
- 当前 Broker 固定绑定 `127.0.0.1:1883`，没有 LAN 地址环境变量覆盖。不要配置路由器端口转发或公开公网端口。LAN 访问属于后续单独确认的阶段，需先核对设备网段、主机 IP、防火墙来源限制，并评估 1883 明文凭据风险。
- 真正的 ZigBee 网关与 STM32 传感节点尚未联调；模拟器通过不等于物理设备在线。图片素材和真机联调均安排在本地闭环之后。
