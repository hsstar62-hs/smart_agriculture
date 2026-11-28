# 番茄智慧农业检测与运维系统

面向山西省运城市番茄温室的物联网监测与运维项目。系统围绕温室环境数据采集、设备与告警管理、数据可视化和 MQTT 接入验证建设。

## 项目场景

- 作物：番茄
- 地点：山西省运城市
- 温室：冬暖日光温室，东西走向，总跨度 9 m，长度 80 m
- 设备方案：STM32 采集节点通过 ZigBee 接入边缘网关

## 系统架构

```text
STM32 传感节点 -- ZigBee --> 边缘网关
                                |
                                | MQTT（当前为本机模拟）
                                v
                         Mosquitto Broker
                                |
                         MQTT Bridge
                                |
                                v
                    Supabase / PostgreSQL
                                |
                                v
                      React 运维网页
```

当前以模拟消息完成本地 MQTT 到 Supabase 的验证闭环。真实 ZigBee 网关、STM32 设备尚未联调；网页和服务也尚未部署为生产系统。

## 主要功能

- `/demo`：智慧温室模拟数据展示。
- `/ops/login`、`/ops`：运维账号登录及受保护的工作台。
- `/ops/greenhouse`：温室尺寸编辑、Three.js 三维空间/设备点位模型和模拟运维验收。
- 设备、环境读数、告警和温室空间档案展示。
- MQTT 桥接健康状态、数据格式校验及本地样例消息验证。
- Supabase 数据库迁移、种子数据和数据库测试。

温室空间页是本地模拟原型：温室尺寸、区域、设备台账和建议点位保存在本地 Supabase；点击“上传并替换模拟数据”后，模拟遥测和设备在线/离线状态写入本地 Supabase，并替换该示范温室此前的模拟遥测。告警确认/解决与执行器展示状态仍在浏览器内模拟，不调用 MQTT，也不代表现场设备已经安装或控制成功。日常通过 `./start-local.sh` 启动时会注册每日清理任务，删除示范温室中超过 30 天的模拟读数，保留种子数据、MQTT 数据和其他温室数据。三维模型和尺寸均为可编辑工程估算，不能用作施工图。

## 技术栈

| 层次     | 技术                                |
| -------- | ----------------------------------- |
| 端       | STM32（规划中的采集节点）           |
| 边       | ZigBee 网关（规划中的边缘接入设备） |
| 网       | MQTT、Mosquitto                     |
| 云/数据  | Supabase、PostgreSQL                |
| 应用     | React、TypeScript、Vite             |
| 本地服务 | Node.js、Docker Compose             |

## 本地运行

### 环境要求

- Node.js 22 或更高版本
- Docker Engine 和 Docker Compose
- npm

### 首次配置

在项目根目录安装依赖并启动本地 Supabase：

```bash
npm install
npm --prefix web install
npm exec -- supabase start
```

复制前端环境变量模板：

```bash
cp web/.env.example web/.env.local
npm exec -- supabase status -o env
```

将本地状态输出中的 `API_URL` 和 `ANON_KEY` 填入 `web/.env.local`，对应变量名为 `VITE_SUPABASE_URL` 和 `VITE_SUPABASE_ANON_KEY`。首次初始化本地数据库时运行：

```bash
npm exec -- supabase db reset --local
```

该命令会重置本地数据库，只用于首次初始化或明确需要重建本地数据时。后续日常启动请从项目根目录运行：

```bash
./start-local.sh
```

网页启动后可访问：

- 模拟数据演示：<http://127.0.0.1:5173/demo>
- 运维登录：<http://127.0.0.1:5173/ops/login>
- 温室三维空间与模拟运维：<http://127.0.0.1:5173/ops/greenhouse>（需先登录运维账号）
- 本地 Supabase Studio：<http://127.0.0.1:54323>

本地启动脚本会应用待执行的数据库迁移；需要单独升级时，在项目根目录运行 `npm exec -- supabase migration up --local`。不要用 `db reset` 作为日常升级步骤。温室页的数据库布局保存仅接受 loopback Supabase 地址；浏览器自动化通过固定 fixture 模拟数据库，不访问托管 Supabase、外部网络或 MQTT Broker。

运维账号创建、MQTT Broker 与桥接服务配置详见 [前端本地开发说明](web/README.md) 和 [MQTT Bridge 说明](services/mqtt-bridge/README.md)。

## 目录结构

```text
web/                      React 前端与页面测试
supabase/                 数据库配置、迁移、种子数据和测试
services/mqtt-bridge/     MQTT 消息校验与 Supabase 桥接服务
infra/mqtt/               本地 Mosquitto Broker 配置
docs/                     项目设计说明与实施计划
scripts/                  格式检查和本地启动测试
```

## 验证

```bash
npm --prefix web test
npm --prefix web run build
npm --prefix services/mqtt-bridge test
npm --prefix services/mqtt-bridge run build
```

数据库测试需要本地 Supabase 已启动：

```bash
npm exec -- supabase test db
```

## 安全与部署边界

- `web/.env.local`、MQTT 密码及 Supabase 服务端密钥不会提交到版本库。
- 前端只使用本地 Supabase URL 和公开的 `ANON_KEY`；禁止将 `SERVICE_ROLE_KEY` 放入浏览器环境变量。
- MQTT Broker 当前只绑定本机 `127.0.0.1`，不可供局域网设备直接接入。
- 云端迁移、真实设备接入、局域网部署和公网发布均需单独评估与确认。
