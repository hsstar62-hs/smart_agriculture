# RackNerd 部署与发布计划

日期：2026-11-30  
状态：执行中（安全暂存；公开发布有外部前置条件）

## 目标与安全边界

- 将当前智慧农业工作台和 Wokwi 模拟遥测接收器部署到 RackNerd。
- 233boy sing-box 是不可触碰的既有服务：不停止、不重启、不改配置、不调整防火墙/NAT/路由，不占用它监听的端口。
- 当前 `443` 正由 sing-box 监听；网站服务仅允许绑定 `127.0.0.1` 的独立高位端口。用户已提供域名 `canopyos.eu.cc`，但 DNS 目前没有 A/AAAA/CNAME 记录；不得用裸 IP/HTTP 暴露登录页。
- 不将本地 Supabase URL、service-role key、隧道 token 或其他凭据放进 Git、静态前端之外的公开文件或聊天输出。
- 远端数据库迁移状态必须先确认；迁移未应用时，不能启动会写 Supabase 的接收器。

## 已核对的现状

- RackNerd 为 Ubuntu 24.04，约 1 GiB RAM；Python 3 可用，Node.js 尚未安装。
- sing-box 服务处于 active，当前使用 `443` 及多个自定义 TCP 端口；没有网站端口可供直接使用。
- `web/.env.local` 指向本地 Supabase，不可用于生产构建。
- `services/wokwi-ingest/.env.cloud` 缺失。
- Supabase CLI 管理 API 可访问，项目状态 healthy；Supabase 项目区域为 `us-east-1`。数据库直连域名只解析到 IPv6，而 RackNerd 没有 IPv6 地址/路由，因此目前无法读取远端迁移历史。Supabase 官方文档指出 IPv4-only 网络可使用 shared session pooler；其准确 hostname 必须从项目 Connect 对话框取得，不能仅从区域推断。
- `canopyos.eu.cc` 的权威 NS 为 `a.share-dns.com` 与 `b.share-dns.net`，公共 DNS 查询未发现 A/AAAA/CNAME。当前先部署仅本机可访问的暂存并通过 SSH 隧道验收；公开入口还需要域名 DNS 配置与 HTTPS 方案，不能擅自改 NS 或添加记录。
- `sing-box` 未受影响；服务器没有 Node.js，当前只允许先部署静态前端到 loopback。Wokwi 接收器因云端迁移状态、专用服务凭据与 Node runtime 未就绪，不可启动。
- 发布候选使用 GitHub `origin/master` 的 `1ec0697`，因为当前打开的工作区分支 `codex/art-design-pro-frontend-migration` 落后该发布候选；前端/接收器依赖与测试均在对应 master 工作树中验证。
- 生产前端只嵌入 Supabase 公开 anon key；云端 REST API 只读检查可访问并返回 200。当前数据库共有 1 个温室、32 台设备和 37,000 条读数记录。

## 执行步骤

1. 整理发布范围：只构建 `web/dist` 和接收器运行产物；不包含 `.agents/`、`.codex/`、截图、个人 `.env` 及无关文档。
2. 运行前端 typecheck/build、单元测试、lint，接收器 build/tests，SQL 静态测试；对失败项查明原因并修正或明确阻断。
3. 使用 Supabase 项目公开配置进行生产构建；确认产物不包含 localhost Supabase endpoint。管理 API 可访问，但公开域名尚未解析，生产网页暂不具备可验证的自定义 HTTPS 地址。
4. 在 RackNerd 创建独立、非 root 的 Python 静态网页服务，绑定 `127.0.0.1:8080`，支持 SPA 路由回退；不修改 sing-box，也不开放入站端口。通过 SSH 本地端口转发做浏览器验收。
5. 安装并配置 Node.js 22 与 Wokwi 接收器 systemd 服务；只在远端 migration 历史确认含所需 RPC/清理 migration，且凭据安全落盘后启动。
6. 公网发布另设闸门：由用户确认域名 DNS 提供方及 DNS/NS 变更范围后，再确定 TLS 入口。若采用 Cloudflare Tunnel，需要先将域名接入 Cloudflare DNS 并配置记录；配置/迁移 NS 会影响该域名现有 DNS，未经明确授权不得执行。再次确认 sing-box 状态与监听端口未变化。

## 验收与回滚

- 构建产物仅包含静态页面资源；刷新 `/ops`、`/ops/alarms` 等路由可正确回退到 `index.html`。
- 服务监听仅 `127.0.0.1:8080`；公网端口与部署前相比无变化，sing-box 仍 active。
- 接收器日志不含 MQTT payload 或 service-role key；运行期间只写入项目约束的模拟遥测。
- 任一部署检查失败时，只停止/回退新建的农业服务；不操作 sing-box、SSH、防火墙或既有代理配置。

## 本次执行结果

- 发布候选：`origin/master` 提交 `1ec0697`。
- 已在 RackNerd 私有暂存 `/opt/canopyos-web/releases/1ec0697`，服务 `canopyos-web.service` 已启用并绑定 `127.0.0.1:8080`；无需 Node.js、不开放公网端口。
- `/`、`/demo`、`/ops`、`/ops/alarms`、`/ops/login` 返回 200；`/api/mqtt/healthz` 和不存在的静态资源返回 404，避免把缺失的 MQTT 服务伪装成 SPA 成功响应。
- 通过 SSH 本地端口转发进行 Chromium 验收：演示页面、4 个环境指标、Supabase REST 200、受保护路由重定向均通过，浏览器错误 0。
- sing-box 仍 active；现有公网监听端口集合不变，新增的网页监听仅 loopback。
- 浏览器单测 202/202、SQL 测试 224 项、Playwright 21/21、Wokwi 接收器 26/26、RackNerd SPA 服务单测 3/3 通过。
- 尚未完成公网域名发布：`canopyos.eu.cc` 没有 A/AAAA/CNAME；其 443 被 sing-box 占用。未改 DNS、NS、防火墙或 sing-box。
- Wokwi 接收器未部署/启动：服务器还没有 Node.js，云端迁移历史未能通过 IPv4-only 数据库连接确认，也缺少独立服务凭据；当前不能安全写云端数据。
