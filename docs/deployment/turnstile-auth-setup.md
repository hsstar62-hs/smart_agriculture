# 运维账号注册与 Cloudflare Turnstile 配置

本文说明如何在部署后启用邮箱验证码注册。注册、邮箱验证和 Turnstile 都不会自动授予运维权限；管理员仍需人工审批。

## 1. 应用数据库迁移

先确认 Supabase CLI 当前连接的是目标生产项目，再检查远端迁移历史和 dry-run 清单。本次账号审核功能新增独立的管理员名单、审核历史，以及 `public.current_user_is_operator_admin()`、`public.list_operator_applications()` 和 `public.review_operator_application(...)` RPC。不要将任何 `private.*allowlist` 表暴露给 API，也不要修改现有 RLS 策略。

示例检查命令（在仓库根目录执行）：

```sh
supabase migration list --remote
supabase db push --dry-run --remote
```

先核对命令输出中的目标项目和待执行迁移。预期新增的审核迁移是 `20261201000000_operator_account_review.sql`。只有 dry-run 明确列出这条迁移、且没有未确认的其他迁移时，才按项目既有流程应用数据库迁移。若 CLI 提示迁移历史与本地文件不一致，先找回或核对缺失迁移的原始 SQL，再处理历史；不要为了绕过错误而盲目 repair、回滚或手工改线上迁移记录。数据库变更由项目所有者按既有备份和审批流程执行，本次代码实现不会修改生产数据库。不要将生产 `service_role` 密钥用于浏览器或前端环境变量。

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

## 5. 首位管理员登记与审核

先应用并核对账号审核迁移，再在 Supabase **Authentication → Users** 确认你自己的邮箱已验证。将下面 SQL 中的邮箱替换为你本人确认过的邮箱，只在目标生产项目的 Supabase **SQL Editor** 执行一次。脚本要求恰好匹配一个已验证账号；没有匹配或邮箱重复时会报错，不会授权任何人。首位管理员同时加入独立管理员名单和现有运维名单：

```sql
do $bootstrap$
declare
  bootstrap_email text := '替换为你的已验证邮箱';
  matching_users integer;
  bootstrap_user_id uuid;
begin
  select count(*)
    into matching_users
    from auth.users
    where email = bootstrap_email
      and email_confirmed_at is not null;

  if matching_users <> 1 then
    raise exception 'Expected exactly one confirmed auth user for %, found %',
      bootstrap_email, matching_users;
  end if;

  select id
    into bootstrap_user_id
    from auth.users
    where email = bootstrap_email
      and email_confirmed_at is not null;

  insert into private.operator_allowlist (user_id)
    values (bootstrap_user_id)
    on conflict (user_id) do nothing;

  insert into private.operator_admin_allowlist (user_id)
    values (bootstrap_user_id)
    on conflict (user_id) do nothing;
end;
$bootstrap$;
```

部署前端后，用该管理员账号登录运维工作台，侧栏会出现 **账号审核**。页面只列出邮箱已验证且尚未取得运维权限的申请；管理员可批准并开通、拒绝或重新开放。拒绝不会删除用户账号；批准沿用 `private.operator_allowlist`，申请人重新登录或刷新权限后即可进入工作台。管理员名单和审核 RPC 在数据库端再次校验权限，普通运维账号不能通过直接调用 RPC 越权。邮箱验证只证明用户可访问该邮箱，不等于运维授权。

若需要撤销某位已获批运维人员的权限，先在 **Authentication → Users** 核对邮箱和 UUID，再只删除该用户的运维授权；这不删除 Auth 账号：

```sql
delete from private.operator_allowlist
where user_id = '00000000-0000-0000-0000-000000000000'::uuid;
```

只有在明确要移除管理员身份时，才单独删除其 `private.operator_admin_allowlist` 记录；至少保留一位受信任管理员，避免失去审核入口。

不要按邮箱批量授权、不要把“已注册用户”自动加入名单，也不要在聊天或工单中粘贴 Secret Key、SMTP 密码、JWT 或 `service_role` 密钥。
