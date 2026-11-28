# 阿里云 ECS 常驻模拟数据演示

本手册把现有 Wokwi 数据接收器和新增模拟发布器部署为两项 systemd 服务。启动后，ECS 每 10 秒生成明确的模拟数据，经 HiveMQ 公共测试 Broker 写入 Supabase；个人电脑和 VS Code 关机不影响这两个服务，但 ECS 必须保持运行。

## 安全与数据边界

- 这是软件模拟值，不是真实 ESP32、STM32、ZigBee 或棚内传感器读数；页面仍应显示“模拟数据”。
- ECS 发布器和 VS Code Wokwi 固件会发布同一个演示设备/主题。启用 ECS 服务前，在 VS Code 选择 **Wokwi: Stop Simulator**，不要同时运行两套发布器。
- HiveMQ 公共 Broker 是共享测试服务，仅用于非敏感课堂演示；不要发布真实温室数据、凭据或个人信息。
- Supabase 云端已只读核验：`tomato-simulated-telemetry-cleanup` 每日 03:17 UTC 仅删除演示温室中 `ingest_source = 'simulated'` 且 `recorded_at < now() - interval '10 days'` 的读数。本手册不执行任何云端迁移或删除操作。
- ECS 只需要**出站** TCP 1883（HiveMQ）和 TCP 443（Supabase/API 与安装依赖）。不需要向公网开放 1883、5432、5173、3000 或其他 MQTT/数据库/网页入站端口。继续限制 SSH/Workbench 管理入口。
- `service_role` / secret key 有高权限，只能写进 ECS 上 `/etc/tomato-wokwi-ingest/cloud.env`，不能发到聊天、写入 Git、放进固件或浏览器环境变量。

## 部署前确认

在 ECS Workbench 中确认：

```bash
node --version
npm --version
git --version
curl -I --connect-timeout 10 --max-time 20 https://mirrors.aliyun.com/nodejs-release/v22.23.5/SHASUMS256.txt
```

项目需要 Node.js 22+。确认服务器能出网；若安全组配置了受限的出站规则，允许 TCP 443 和 TCP 1883。不要增加公网入站规则。

## 拉取并构建

以下示例从功能分支 `codex/ecs-simulated-publisher` 拉取；代码发布后再执行。若已存在目录，不要重复 `git clone`，使用 `git -C /opt/smart-agriculture pull --ff-only origin codex/ecs-simulated-publisher` 更新。

```bash
id -u tomato-iot >/dev/null 2>&1 || useradd --system --user-group --no-create-home --shell /sbin/nologin tomato-iot
install -d -o root -g root -m 0755 /opt/smart-agriculture
git clone --branch codex/ecs-simulated-publisher --depth 1 https://github.com/hsstar62-hs/smart_agriculture.git /opt/smart-agriculture
cd /opt/smart-agriculture/services/wokwi-ingest
npm ci
npm run build
npm prune --omit=dev
```

## 安全配置云端密钥

创建只有 root 和专用服务组可读的配置文件，再在 ECS 的编辑器内填写。不要把密钥贴到终端命令、shell 历史或聊天中。

```bash
install -d -o root -g tomato-iot -m 0750 /etc/tomato-wokwi-ingest
install -o root -g tomato-iot -m 0640 /dev/null /etc/tomato-wokwi-ingest/cloud.env
vi /etc/tomato-wokwi-ingest/cloud.env
```

文件内容格式如下，`SUPABASE_SERVICE_ROLE_KEY` 的等号右侧在 ECS 本机填写 Supabase 项目的服务端密钥；不要保留占位文本，不要使用 anon/publishable key：

```dotenv
WOKWI_INGEST_PROFILE=cloud
SUPABASE_URL=https://ebsxgelffzaykdizmnnt.supabase.co
SUPABASE_SERVICE_ROLE_KEY=在ECS本机粘贴项目的服务端密钥
```

保存后再次锁定权限并确认权限（不要 `cat` 打印文件内容）：

```bash
chown root:tomato-iot /etc/tomato-wokwi-ingest/cloud.env
chmod 0640 /etc/tomato-wokwi-ingest/cloud.env
stat -c '%A %U:%G %n' /etc/tomato-wokwi-ingest/cloud.env
```

## 安装并启动服务

先安装单元文件并启动接收器，再启动模拟发布器：

```bash
install -m 0644 deploy/systemd/tomato-wokwi-ingest.service /etc/systemd/system/
install -m 0644 deploy/systemd/tomato-wokwi-simulator.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now tomato-wokwi-ingest.service
systemctl status tomato-wokwi-ingest.service --no-pager
```

接收器日志出现 `broker_subscribed` 后，再启用发布器：

```bash
systemctl enable --now tomato-wokwi-simulator.service
systemctl status tomato-wokwi-simulator.service --no-pager
```

## 验收和日常管理

查看最近日志：

```bash
journalctl -u tomato-wokwi-ingest.service -n 30 --no-pager
journalctl -u tomato-wokwi-simulator.service -n 30 --no-pager
```

正常时，接收器应先有 `broker_subscribed`，随后每约 10 秒出现 `message_accepted` 且 `readings: 4`；发布器有 `simulator_message_published`。打开已部署的网站，确认最新读数来自 `SIM-ESP32-01` 并标记为“模拟数据”。模拟发布器会在重启后自动启动；服务器重启后也会由 systemd 拉起。

停止演示并禁用开机自启：

```bash
systemctl disable --now tomato-wokwi-simulator.service tomato-wokwi-ingest.service
```

这只停止模拟发布和接收服务，不会删除 Supabase 数据；已核验的每日任务只按 10 天规则清理演示温室模拟读数。
