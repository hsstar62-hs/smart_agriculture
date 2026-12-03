# 运维账号人工审核台 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在现有 Vue 运维工作台内提供管理员专属的申请审核、批准、拒绝和重新开放功能。

**Architecture:** 新增私有管理员名单和审核记录表，通过受限的 Postgres RPC 校验管理员身份并读取/修改审核状态。Vue auth/router 负责体验层的管理员状态和路由保护，审批页只调用 RPC，真正的安全边界保留在数据库端。

**Tech Stack:** Supabase PostgreSQL / pgTAP、Vue 3、Vue Router、TypeScript、Vitest、Playwright。

**Spec:** `docs/superpowers/specs/2026-12-01-operator-account-review-design.md`

## Global Constraints

- `private.operator_admin_allowlist` 独立标识管理员；首位管理员需通过一次 SQL 明确登记。
- `private.operator_access_reviews` 保存批准/拒绝记录；批准继续写入既有 `private.operator_allowlist`。
- 所有公开审批 RPC 必须在数据库端校验管理员身份，使用 `search_path = ''` 并完整限定对象名，撤销 `PUBLIC`/`anon` 权限并只授予 `authenticated`。
- 不向浏览器暴露 `auth.users`、私有表、`service_role` 或其他管理密钥。
- 不改变现有注册/邮箱验证、运维权限/RLS、Cloudflare、代理或服务器配置。
- 当前共享工作区已有其他未提交改动；只修改本计划列出的必要文件，不暂存、提交或推送这些既有改动。

## Review Focus

- 非管理员绕过隐藏入口直接调用 RPC：SQL 安全测试必须断言读写 RPC 返回权限错误。
- 未验证邮箱或不存在的 Auth UUID 被批准：SQL 测试必须断言失败且不进入运维名单。
- 伪造审核动作或重复审批：SQL 测试必须断言非法状态报错、批准幂等、拒绝不授予运维权限。
- 管理员状态 RPC 失败时前端开放入口：auth/router 测试必须断言失败关闭。
- 审核列表为空或 RPC 出错时页面无反馈：页面测试必须断言有明确空态/错误态，并能重试。
- 窄屏审核操作横向溢出：Playwright 检查手机 viewport 的页面宽度、操作按钮可见和交互。

---

### Task 1: 数据库管理员名单与审批 RPC

**Files:**
- Create: `supabase/migrations/20261201000000_operator_account_review.sql`
- Create: `supabase/tests/operator_account_review_test.sql`

**Interfaces:**
- `private.is_operator_admin() returns boolean`
- `public.current_user_is_operator_admin() returns boolean`
- `public.list_operator_applications()` returns verified applicants with `user_id`, `email`, `created_at`, `status`, and `reviewed_at`.
- `public.review_operator_application(p_user_id uuid, p_decision text) returns void`, where `p_decision` is `approved`, `rejected`, or `reopen`.

- [x] **Step 1: Write pgTAP assertions first.** Cover private tables/RLS/grants, fixed-search-path definer RPCs, non-admin rejection, verified-user requirement, approve → allowlist, reject → no allowlist, reopen, and invalid decisions.
- [x] **Step 2: Run the SQL test suite and confirm the new assertions fail because the schema/RPCs do not exist.** Run `supabase test db`; expected: failures identify missing new objects or behavior, not SQL parse errors.
- [x] **Step 3: Implement the migration.** Create the two private tables, helper, self-status/list/review RPCs, grants and revocations. Keep existing operator authorization policies untouched.
- [x] **Step 4: Run the SQL test again.** Expected: all assertions pass, including denied execution for a signed-in non-admin.

### Task 2: Admin status, guarded route, and navigation

**Files:**
- Modify: `web/src/features/auth/vueAuthService.ts`
- Modify: `web/src/features/auth/vueAuthService.test.ts`
- Modify: `web/src/features/auth/LoginPage.test.ts`
- Modify: `web/src/features/auth/OperatorAccessPendingPage.test.ts`
- Modify: `web/src/app/router.ts`
- Modify: `web/src/app/router.test.ts`
- Modify: `web/src/features/ops/OpsLayout.vue`
- Modify: `web/src/features/ops/OpsLayout.test.ts`
- Modify: `web/src/features/dashboard/types.ts`

**Interfaces:**
- `OperatorAdminStatus = 'unknown' | 'allowed' | 'denied' | 'unavailable'`
- `AuthService.operatorAdminStatus: ComputedRef<OperatorAdminStatus>`
- `AuthService.refreshOperatorAdminAccess(): Promise<OperatorAdminStatus>`
- Route metadata `requiresOperatorAdmin?: boolean`; `/ops/account-review` is nested under the existing authenticated operator shell.

- [x] **Step 1: Add failing auth-service tests.** Assert admin status maps true/false/RPC error to allowed/denied/unavailable, resets on session changes, and stale results cannot authorize a different session.
- [x] **Step 2: Run `npm --prefix web test -- src/features/auth/vueAuthService.test.ts`; confirm failures are only missing admin state/check behavior.**
- [x] **Step 3: Implement the admin-status RPC check and generated function types.** Preserve the existing operator-status behavior and fail closed.
- [x] **Step 4: Add failing router and OpsLayout tests.** Assert admin-only route redirects denied/unavailable operators to `/ops`, keeps authorized admins on the requested route, and renders the “账号审核” nav item only for admins.
- [x] **Step 5: Run `npm --prefix web test -- src/app/router.test.ts src/features/ops/OpsLayout.test.ts`; confirm the new assertions fail before implementation.**
- [x] **Step 6: Implement the route metadata guard and admin-only side-navigation entry, loading admin status once per Ops shell session.**
- [x] **Step 7: Run the auth-service, router, and OpsLayout tests.**

### Task 3: Review API and approval page

**Files:**
- Create: `web/src/features/ops/operatorAccessReviewService.ts`
- Create: `web/src/features/ops/operatorAccessReviewService.test.ts`
- Create: `web/src/features/ops/OperatorAccessReviewPage.vue`
- Create: `web/src/features/ops/OperatorAccessReviewPage.test.ts`
- Create: `web/src/features/ops/operator-access-review.css`
- Modify: `web/src/app/router.ts`
- Modify: `web/src/features/dashboard/types.ts`

**Interfaces:**
- `OperatorApplication = { userId: string; email: string; createdAt: string; status: 'pending' | 'rejected'; reviewedAt: string | null }`
- `OperatorAccessReviewService.list(): Promise<OperatorApplication[]>`
- `OperatorAccessReviewService.review(userId: string, decision: 'approved' | 'rejected' | 'reopen'): Promise<void>`

- [x] **Step 1: Write failing service tests.** Assert exact RPC names/arguments and that Supabase errors propagate without being converted into success.
- [x] **Step 2: Run the service test and confirm it fails because the service does not exist.**
- [x] **Step 3: Implement the narrow RPC service and function types.** Do not query `auth.users` or private tables directly from Vue.
- [x] **Step 4: Write failing page tests** for loading, pending/rejected tabs, empty state, approve/reject/reopen actions, visible result/error messages, and preventing double submission.
- [x] **Step 5: Run the page test and confirm it fails on the absent page behavior.**
- [x] **Step 6: Implement the page in the current operations visual system.** Use the existing `ops-*` tokens, semantic buttons and labels; show desktop table and mobile stacked rows; make rejected applications reopenable.
- [x] **Step 7: Run service/page tests and update router/side-navigation integration tests.**

### Task 4: Bootstrap guide and full verification

**Files:**
- Modify: `docs/deployment/turnstile-auth-setup.md`
- Create: `web/e2e/operator-account-review.spec.ts`
- Modify: `web/e2e/dashboard.spec.ts`
- Modify: `web/e2e/greenhouse-space.spec.ts`

- [x] **Step 1: Document the one-time bootstrap SQL.** It must look up one confirmed user by exact email, then add that UUID to both operator and admin allowlists; include safe handling of missing/multiple matches and note that it runs only in Supabase SQL Editor.
- [x] **Step 2: Document rollout sequence.** Review migration target/dry-run, apply migration using the existing production procedure, bootstrap the first admin, redeploy the frontend, then exercise approve/reject/reopen.
- [x] **Step 3: Run frontend tests, SQL tests, lint, typecheck, and production build.** Report any unrelated pre-existing failure without hiding it.
- [x] **Step 4: Run the Playwright browser check at desktop and narrow phone sizes.** Confirm the admin link and page content in a seeded test state, no horizontal overflow, and no console errors; route denial is covered by the router test.
- [x] **Step 5: Inspect the final diff.** Confirm no ignored secrets, unrelated changes, generated screenshots, or user modifications were staged/rewritten; do not commit, push, apply remote migration, or deploy without a separate request.

