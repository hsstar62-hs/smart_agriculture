# 运城番茄智慧农业监测

Vue 3 + TypeScript 前端（Vite、Element Plus、Tailwind CSS），提供公开的模拟数据演示页 `/demo`、单账号运维登录 `/ops/login`、受保护的运维页 `/ops`，以及温室三维空间/模拟运维页 `/ops/greenhouse`。本阶段只在本机开发验收，不执行云端迁移或网页发布，也不包含设备控制命令。

## 本地启动

### 日常一键启动

完成首次配置后，从项目根目录运行：

```bash
./start-local.sh
```

脚本会启动本地 Supabase、应用所有待执行迁移、幂等注册每日 03:17 UTC 的模拟数据保留任务、打开 Studio（<http://127.0.0.1:54323>）并启动网页运维登录页。清理任务只删除示范温室中超过 30 天的 `simulated` 遥测，保留种子数据、MQTT 数据和其他温室的数据。按 `Ctrl+C` 只停止网页开发服务器；Supabase 会继续运行。日常启动不要运行数据库重置命令。

### 首次配置或单独启动组件

首次使用时，在项目根目录安装 Supabase CLI，再安装前端依赖：

```bash
npm install
npm --prefix web install
```

先启动本地 Supabase。仅在首次初始化数据库或明确要重置本地数据时，才运行 `db reset --local`：

```bash
npm exec -- supabase start
npm exec -- supabase db reset --local
```

`db reset --local` 会重置本地数据库，不属于日常启动步骤。

复制环境变量模板：

```bash
cp web/.env.example web/.env.local
npm exec -- supabase status -o env
```

从状态输出中只复制本地 `API_URL` 和 `ANON_KEY`，分别填入 `web/.env.local` 的 `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`。`ANON_KEY` 是浏览器公开客户端密钥，授权由数据库 RLS 执行。**不要复制 `SERVICE_ROLE_KEY`，不要把 PAT、数据库密码或任何可绕过 RLS 的密钥放进前端。** `.env.local` 不提交到 Git。

在 Supabase Studio 的 Authentication 页面创建一个本地运维账号（Studio 地址：<http://127.0.0.1:54323>）。从 Auth 用户列表取得 UUID 后，在 SQL Editor 将该 UUID 加入私有 `private.operator_allowlist` 表。该表不对 Data API 暴露，客户端只能通过授权策略检查运维身份；不要把账号密码或 UUID 提交到 Git。公开注册已关闭。

启动页面：

```bash
npm --prefix web install
npm --prefix web run dev -- --host 127.0.0.1
```

打开 <http://127.0.0.1:5173/demo> 查看模拟数据；登录后可从 `/ops` 进入运维页面。

### 温室三维空间与模拟运维

登录运维账号后打开 <http://127.0.0.1:5173/ops/greenhouse>。页面以本地 Supabase 中的温室尺寸、区域、设备台账、传感器通道和建议点位构建 Three.js 模型。默认场景为运城冬暖日光温室估算值：跨度 9m、棚内净宽 8.2m、棚长 80m、6 条栽培垄；垄数、宽度、通道、棚长及可编辑结构高度可调整。净宽由横向区域尺寸计算，组合超出布局边界的修改不会保存。所有未现场核实的尺寸和设备点位均为工程估算/建议点。

温室页可切换正常、高温、土壤缺水及设备离线情境。选择后只在页面预览；点击“上传并替换模拟数据”才会将当前情境的传感器读数和设备在线/离线状态写入本地 Supabase，并原子替换该示范温室此前的模拟读数。告警确认/解决与执行器展示状态仍只在页面内存中，不写入告警表、不连接 STM32、ZigBee 或 MQTT Broker，也不发送物理控制命令。页面只允许将布局保存到 loopback Supabase；自动化测试拦截数据请求并使用固定模拟 fixture。

更新本地空间表结构时，在项目根目录执行 `npm exec -- supabase migration up --local`，再按需运行 `npm exec -- supabase test db`。不要使用远程迁移，也不要为日常升级运行数据库重置。

运维区的 `/ops/integrations/mqtt` 展示桥接健康状态和设备上报格式。桥接服务未启动时页面应显示“未知/未连接”，不会用模拟数据伪装在线。浏览器只请求同源 `/api/mqtt/healthz`；Vite 开发服务器将 `/api/mqtt` 转发到本机 `127.0.0.1:1880` 并去掉此前缀。浏览器不会、也不应直接连接 MQTT TCP 端口 `1883`。该代理仅用于本地开发，生产环境需另行提供受保护的同源健康 API。

前端 `.env.local` 只配置 `VITE_SUPABASE_URL` 和 `VITE_SUPABASE_ANON_KEY`。MQTT 用户名、密码和 Supabase `service_role` 只允许保存在服务端，不得放入浏览器环境变量。

## 验证

端到端验收使用本机已安装的 Google Chrome。

```bash
npm exec -- supabase test db
npm --prefix web test
npm --prefix web run typecheck
npm --prefix web run lint
npm --prefix web run build
npm --prefix web run test:e2e
```

数据库重置仅可使用明确的本地目标：

```bash
npx supabase db reset --local
```

不要去掉 `--local`，也不要运行 `supabase db push --remote`。向托管 Supabase 应用迁移、调整云端 Auth 或部署网页属于后续阶段，需另行确认。
