# 运维账号注册与 Cloudflare Turnstile 配置

本文说明如何在部署后启用邮箱验证码注册。注册、邮箱验证和 Turnstile 都不会自动授予运维权限；管理员仍需人工审批。

## 1. 应用数据库迁移

先确认 Supabase CLI 当前连接的是目标生产项目，再检查远端迁移历史和 dry-run 清单。此次功能新增 `public.current_user_is_operator()`，只返回当前登录用户是否在私有运维名单中。不要将 `private.operator_allowlist` 暴露给 API，也不要修改现有 RLS 策略。

示例检查命令（在仓库根目录执行）：

```sh
supabase migration list --remote
supabase db push --dry-run --remote
```

先核对命令输出中的目标项目和待执行迁移。此次迁移已在 Supabase SQL Editor 中执行，并已用 `supabase migration repair 20261130120000 --status applied --remote=...` 记录到远端迁移历史；正常情况下 dry-run 不应再显示它待执行。若迁移历史或 dry-run 还列出其他迁移，不要直接运行 `db push`，先确认每一项都属于本次发布。只有核对目标项目、备份策略和完整待执行清单后，才按项目既有流程应用迁移。不要将生产 `service_role` 密钥用于浏览器或前端环境变量。

## 2. 创建 Turnstile 小组件

1. 在 Cloudflare 控制台打开 **Turnstile** 并新增 Widget，选择适合登录表单的托管验证模式。
2. Hostname 填实际公开访问运维登录页的主机名，不带协议、路径或端口：`http.canopyos.eu.cc`。若以后也通过其他主机名访问，应把那个主机名一并加入。
3. 保存后复制 **Site Key** 和 **Secret Key**。Site Key 是公开值；Secret Key 是服务端凭据。

## 3. 配置 Supabase Auth

在目标 Supabase 项目的 **Authentication → Bot and Abuse Protection / CAPTCHA** 中：

1. 启用 CAPTCHA protection，provider 选择 `Turnstile`。
2. 将 Turnstile **Secret Key** 填入 Supabase 的 CAPTCHA secret 设置并保存。该密钥只保存在 Supabase，不要放入 `.env` 前端变量、仓库文件、网页源码或截图。
3. 在 **Authentication → Providers → Email** 确认 Email provider 已启用、允许用户注册，并要求新邮箱确认。
4. 在 **Authentication → URL Configuration** 将 Site URL 设为 `https://http.canopyos.eu.cc`，并按实际邮件回跳流程增加精确 Redirect URL。当前页面内输入 6 位验证码完成验证，不依赖邮件中的任意 URL 回跳。
5. 配置生产 SMTP（主机、端口、用户名、密码和已验证发件人）。Supabase 默认测试邮件服务不适合生产收信。凭据仅通过 Supabase 控制台的服务端配置保存。
6. 编辑 **Confirm signup** 邮件模板，使邮件清楚显示验证码，例如正文包含 `{{ .Token }}`；不要只发送 magic-link 链接。保持 6 位验证码长度，并检查验证码有效期和发送频率限制。

## 4. 构建前设置公开 Site Key

给前端生产构建环境设置：

```dotenv
VITE_TURNSTILE_SITE_KEY=replace-with-cloudflare-site-key
```

它会进入浏览器构建产物，因此它必须是 Site Key 而不是 Secret Key。设置后重新构建并发布静态前端；再从 `https://http.canopyos.eu.cc/ops/login` 实测人机验证、注册邮件收件、六位验证码验证、登录和退出。不得为了让页面继续而绕过未配置或失败的人机验证。

本地 Supabase 配置已开启 Email 注册和邮箱确认，邮件仍由本地 Inbucket 捕获；本地 OTP 集成测试可从 Inbucket 收件箱读取。生产 Turnstile Secret、SMTP 密码和线上 Auth 设置不写入 `supabase/config.toml`。

## 5. 人工审批运维权限

先在 Supabase **Authentication → Users** 中核对已验证申请人的邮箱和用户 UUID。审批前可在 SQL Editor 查询确认：

```sql
select id, email, email_confirmed_at
from auth.users
where lower(email) = lower('申请人的邮箱');
```

确认邮箱和 UUID 无误后，将该 UUID 加入私有运维名单（把 UUID 替换为刚核实的值）：

```sql
insert into private.operator_allowlist (user_id)
values ('00000000-0000-0000-0000-000000000000'::uuid)
on conflict (user_id) do nothing;
```

用户重新检查权限或重新登录后才能进入运维工作台。邮箱验证只证明用户可访问该邮箱，不是运维授权。撤销权限时删除核对过的 UUID：

```sql
delete from private.operator_allowlist
where user_id = '00000000-0000-0000-0000-000000000000'::uuid;
```

不要按邮箱批量授权、不要把“已注册用户”自动加入名单，也不要在聊天或工单中粘贴 Secret Key、SMTP 密码、JWT 或 `service_role` 密钥。
