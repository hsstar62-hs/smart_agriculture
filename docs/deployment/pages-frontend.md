# CanopyOS 前置展示页与运维登录发布

## 入口与构建

| 路径 | 内容 | 构建产物 |
| --- | --- | --- |
| `/` | CanopyOS 点描农业展示页 | `web/dist/index.html` |
| `/ops`、`/ops/*` | Vue 运维工作台、登录、账号申请与权限审核 | `web/dist/ops-shell.html` |
| `/demo`、`/ui-preview` | 既有演示与界面预览 | 同一个 Vue 应用 |
| `/assets/*` | Vite 生成的指纹资源 | 保持独立静态文件 |

生产地址为 `https://http.canopyos.eu.cc/`，运维入口为 `https://http.canopyos.eu.cc/ops`。Pages 项目为 `smart-agriculture`，默认域名为 `smart-agriculture-aq8.pages.dev`，GitHub 仓库为 `hsstar62-hs/smart_agriculture`，生产分支为 `master`。

Cloudflare Pages 保持根目录 `web`、构建命令 `npm run build`、输出目录 `dist`。`postbuild` 在 Vite 完成后保留应用入口为 `ops-shell.html`，再将根目录的 `canopyos_dappled_source.html` 复制为站点首页。构建先检查两个输入文件，缺失时直接失败。

`web/public/_redirects` 使用 200 内部重写到无扩展名的 `/ops-shell`，覆盖 `/ops` 及其子路径，浏览器地址保持不变。Pages 会将带 `.html` 的目标地址规范化为 308 重定向，因此规则不能填写 `/ops-shell.html`；磁盘产物仍是 `ops-shell.html`。规则不匹配 `/assets/*`，避免将 JS、CSS 请求重写成 HTML。Vite 插件为本地开发和生产预览提供相同入口分工。

## 发布内容与边界

展示页保留自包含场景、离线资源、交互和原代码来源注释；接入表单仍只在浏览器中校验并反馈，不发送联系信息。发布时运维链接转为同站点 `/ops`，适用于生产域名和预览域名。

登录页使用独立实现的 Canvas 字符群游背景，支持昼夜切换、暂停、减少动态与隐藏时停止绘制，主题偏好复用工作台浏览器存储。登录、注册、验证码、Turnstile 和后端权限校验仍由现有认证流程处理。此发布不应用数据库迁移，也不发布 MQTT 接收服务。

## 本地复核与后续更新

```sh
cd web
npm ci
npm test
npm run lint
npm run build
npm run preview -- --host 127.0.0.1 --port 5193
```

检查首页、`/ops` 未登录跳转、`/ops/login` 直接访问、手机布局、主题切换和深链接刷新。发布后另用 HTTP 请求确认 `/ops/login` 直接返回 200 且没有 `Location` 重定向；Vite 预览不能替代 Pages 的地址规范化验收。真实账号登录与 Turnstile 校验需在已配置的域名环境验证，不以界面测试替代。

后续更新展示页时同步根目录自包含 HTML，并提交相关登录或构建修改；推送到 `master` 会触发既有 Pages Git 构建。通过对应提交的 GitHub `Cloudflare Pages` 检查及生产入口复核结果确认发布，不能只依据本地构建成功。

## 2026-12-13 访问修复

已复现浏览器直接请求 Supabase 时停留加载，独立只读请求也在 12 秒内未收到数据表响应。生产 HTTP 请求现经同站点 `/api/supabase/auth/v1/*` 与 `/api/supabase/rest/v1/*` 转发，Pages Function 只访问配置的 HTTPS Supabase 地址。`_routes.json` 将函数范围限制在此路径，首页和工作台静态文件继续直接提供。

转发保留调用者原有公开 API key、会话 Authorization、请求体和查询参数，不注入任何高权限 key，不跳过 CAPTCHA 或数据库 RLS，不自动重发登录 POST，也不缓存响应。SDK 仍使用原 Supabase 项目 URL，因此原会话存储键不变。函数读取现有 `VITE_SUPABASE_URL`，未配置时使用此项目已有公开地址；开发环境继续直连本地服务。

登录页不再在提交前重置 Turnstile；失败后更新挑战，防止重复提交，重新验证成功时清除旧错误。代理测试运行 `node --test scripts/supabase-proxy.test.mjs`，认证与传输测试运行 `npx vitest run src/lib/supabase/transport.test.ts src/features/auth/LoginPage.test.ts src/features/auth/TurnstileChallenge.test.ts src/features/auth/vueAuthService.test.ts`。上线后必须复核真实数据接口，不能仅以页面返回 200 判定恢复。

回退时撤销本次发布提交并推送，或在 Pages 控制台选择上一条已成功的生产部署回退；不覆盖环境变量与域名绑定。发布不需要修改 DNS。
