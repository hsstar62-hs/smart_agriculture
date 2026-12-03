# 运维登录、邮箱验证码注册与 Cloudflare Turnstile 设计

## 状态

已获用户确认，进入实施计划阶段。

## 目标

- 保留公开演示页现有的“运维登录”入口，确保其进入新的登录/注册流程。
- 保留当前邮箱+密码登录，同时增加邮箱+密码注册与 6 位邮件验证码验证。
- 登录/注册请求使用 Cloudflare Turnstile 防机器人。
- 新注册用户验证邮箱后仍处于待授权状态；只有加入现有 `private.operator_allowlist` 后才能进入运维区。
- 保持现有 RLS、RPC 操作员校验和 RackNerd 上的 sing-box、代理端口、Cloudflare Tunnel 不变。

## 当前实现依据

- `/demo` 是公开演示页面，目前路由表没有运维登录的明显入口。
- `/ops/login` 已有主题化的双栏邮箱+密码登录页。
- 运维数据由 `private.operator_allowlist` 与 `private.is_operator()` 限制；运维数据库策略/RPC 已做操作员校验。
- Vue 路由目前只检查是否存在 Supabase session，尚未检查用户是否在 operator allowlist。
- 本地 Supabase 配置关闭新注册，CAPTCHA 配置示例仍被注释；生产 Supabase Auth 配置需单独启用。
- `DashboardMasthead.vue` 已经有 `/ops/login` 的导航入口，不应再重复添加一个。

## 方案取舍

- 只给现有密码登录增加 Turnstile：改动小，但不提供用户请求的邮箱验证码注册。
- 给登录页增加邮箱验证码注册，并结合 Turnstile 与人工授权：已选方案，满足注册验证需求，同时维持运维权限的人工审批边界。
- 使用 Cloudflare Access 代替站内账号流程：会把身份验证移到站外，和项目内的主题化登录/验证码注册不一致，因此不采用。

## 非目标

- 不向每个完成邮箱验证的人自动授予运维权限。
- 不新增账号审批后台、角色管理页面、社交登录或自助找回密码流程。
- 不修改公开演示看板的访客权限、代理/VPN、RackNerd 服务、Cloudflare Tunnel、DNS 或 TLS 配置。

## 用户流程

1. 用户从演示页现有“运维登录”入口进入 `/ops/login`。
2. 登录页保留现有视觉布局，卡片顶部提供“登录 / 申请运维账号”切换。
3. 登录流程：邮箱、密码、Turnstile 验证通过后调用 Supabase 邮箱密码登录；成功后查询当前用户是否有运维权限。
4. 注册流程：邮箱、密码、确认密码、Turnstile；提交后发送 Supabase 邮件验证码。用户输入 6 位验证码后完成邮箱验证。
5. 邮箱验证成功但用户未被加入 allowlist 时，显示主题一致的“申请已验证，等待运维授权”页面。此用户不能打开运维工作台或执行任何操作；页面提供“重新检查权限”和“退出登录”。
6. 管理员在 Supabase 管理端确认申请人后，将该 Auth 用户 UUID 加入 `private.operator_allowlist`。用户重新检查或重新登录后即可进入运维区。

## 界面设计

延续现有温室/林地风格，不引入通用紫色渐变或独立的账号系统视觉。公开演示页的入口保持次要层级；登录/注册仍使用现有左右分栏结构，验证码和状态提示放在表单内部，不改变主品牌构图。

颜色：

- 森林主色 `#214737`：主按钮、关键标题。
- 叶片绿 `#4C8558`：成功态、选中状态。
- 雾面底色 `#F1F5EF`：页面背景与柔和区域。
- 温室白 `#FCFDFB`：表单卡片和输入框。
- 番茄陶土 `#C56A4F`：警示/少量强调，不作为主按钮色。
- 柔和边线 `#D7E2D7`：输入框和卡片边界。

字体层级：

- 页面主标题：30 px / 38 px，常规到中等字重。
- 表单卡片标题：24 px / 32 px，中等字重。
- 字段标签与正文：14 px / 20 px。
- 验证提示、辅助说明：12 px / 18 px；错误与成功提示不只靠颜色区分。

桌面布局草图：

```text
┌────────────────────────────────────────────────────────────────────────┐
│ [温室标志] 运城番茄 · 设施运维平台             [演示大屏] [运维登录]   │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│   运维工作台                         ┌──────────────────────────────┐ │
│   山西 · 运城 / 番茄种植区            │ [登录] [申请运维账号]         │ │
│   ZigBee  STM32  MQTT                 │ 邮箱                         │ │
│                                      │ 密码                         │ │
│                                      │ [Cloudflare 人机验证]        │ │
│                                      │ [进入运维台]                  │ │
│                                      │ 仅授权运维人员可访问          │ │
│                                      └──────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────┘
```

手机端将品牌介绍收为顶部简短标题，表单卡片占据主体宽度；验证码控件和按钮不允许横向溢出。

## 安全边界与实现

- Turnstile 只证明请求通过了 Cloudflare 人机验证，不等同于邮箱验证，也不授予任何权限。
- Supabase Auth 承担验证码发送、OTP 验证、密码哈希和 session；不自建验证码存储或发送接口。
- Supabase Auth CAPTCHA provider 配置为 `turnstile`：Cloudflare sitekey 作为前端公开配置，Turnstile secret 只填入 Supabase Auth CAPTCHA 配置，绝不写入 `VITE_*`、仓库或浏览器代码。
- Turnstile widget 的短时 token 在每次认证请求前获取；过期/失败时重置并提示重试。Supabase Auth 服务端执行真实 CAPTCHA 校验。
- 密码登录、注册、发送/重发 OTP 请求使用 Turnstile token；过期时必须重新完成验证。验证码核对仍由 Supabase Auth 执行并受其验证码校验与速率限制保护；即使 Auth SDK 接受验证码核对请求中的 CAPTCHA 字段，也不把客户端控件当作服务端授权边界。
- 新增一个仅对已登录用户可执行的公开 RPC，例如 `public.current_user_is_operator()`，只返回当前 `auth.uid()` 是否在 allowlist；函数不能接受用户 UUID 参数。Vue 路由基于该结果保护 `/ops/**`，未授权用户转至待授权页。
- 原有 RLS 和所有高权限 RPC 校验保持独立且不削弱；前端路由检查只是用户体验，数据库授权才是最终安全边界。
- Supabase Cloud 邮箱验证码注册需开启 signup/email confirmation，并配置可投递生产邮件的自定义 SMTP 与 OTP 邮件模板。不要依赖默认测试邮件服务作为生产发信方案。
- 注册入口公开会允许用户创建普通 Supabase Auth 用户，但不会自动授权运维；通过 Turnstile 与 Supabase Auth rate limits 降低滥用风险。审批操作初期由管理员在 Supabase 管理端完成，不新增管理用户界面。
- 仅改应用前端、Auth service、路由授权检查与数据库迁移/测试；不触碰代理配置、服务器端口、Tunnel route 或 DNS。

## 验收标准

- `/demo` 可见“运维登录”，可进入现有 `/ops/login`。
- 现有操作员仍可通过邮箱+密码登录；密码登录、注册或发送验证码时 CAPTCHA 缺失、失败或过期不能成功。
- 新用户可通过邮箱验证码完成注册和邮箱验证；错误码、过期码、重发等待、重复注册均有可理解的状态提示。
- 邮箱验证成功但不在 allowlist 的用户只能看到待授权状态，不能进入任何 `/ops/**` 页面或调用受保护数据库操作。
- 管理员加入 allowlist 后，用户重新检查/登录可以进入运维工作台；移出 allowlist 后，即使已有 session，下一次路由权限检查或受保护 RPC 也不能继续授权。
- 现有 RLS/RPC 安全测试继续通过；新增路由、认证服务与 pending 状态测试通过；生产构建通过；用 Playwright 检查桌面/手机布局与浏览器 console。
- Cloudflare Turnstile、Supabase Auth SMTP/CAPTCHA 和生产 Supabase migration 需要按上线清单人工配置/应用；不把 secret 或 Supabase service-role key 放入前端。

## 外部配置清单

1. Cloudflare Turnstile 创建 widget，允许 `canopyos.eu.cc`（如实际使用 `www` 子域，也一并加入）。
2. 将 sitekey 配为前端公开环境变量；将 secret 配入 Supabase Auth CAPTCHA provider，确认 provider 为 Turnstile。
3. Supabase Auth 启用 email signup 和 email confirmation，配置自定义 SMTP；邮件模板包含 6 位 OTP，并配置站点 URL 与 redirect allowlist。
4. 应用并验证数据库 migration 后，用现有操作员账号做登录与 allowlist 权限回归测试。

## 文档依据

- Supabase Auth CAPTCHA / Turnstile: https://supabase.com/docs/guides/auth/auth-captcha
- Supabase Auth SMTP: https://supabase.com/docs/guides/auth/auth-smtp
- Supabase Email OTP: https://supabase.com/docs/guides/auth/auth-email-templates
- Cloudflare Turnstile client widget: https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/
- Cloudflare Turnstile server-side validation: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
