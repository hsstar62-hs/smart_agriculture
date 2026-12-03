# Turnstile and Email OTP Authentication Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Turnstile-protected operator sign-in and email-code registration while requiring manual operator approval for every new account.

**Architecture:** Supabase Auth remains the only credential and OTP provider. A narrowly scoped `public.current_user_is_operator()` RPC exposes only the signed-in caller's allowlist status; Vue routing uses it as a UX gate while existing RLS and operator-only RPC checks remain authoritative. A small Turnstile widget provides fresh CAPTCHA tokens to protected Auth requests, and the current themed login page gains a registration/code-verification state.

**Tech Stack:** Vue 3, TypeScript, Vue Router, `@supabase/supabase-js` v2, Cloudflare Turnstile explicit-render widget, Supabase PostgreSQL/pgTAP, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-turnstile-email-otp-auth-design.md`

## Global Constraints

- Turnstile is bot protection; a six-digit Supabase email OTP verifies mailbox access; neither grants operator privileges.
- New users remain pending until an administrator adds their Auth UUID to `private.operator_allowlist`.
- The frontend sitekey may be public; the Turnstile secret must only be configured in Supabase Auth and never committed or exposed through `VITE_*`.
- Supabase Auth owns OTP delivery and verification; production email delivery requires configured SMTP.
- Existing RLS policies and privileged RPC checks remain unchanged and continue to enforce authorization.
- Do not change RackNerd sing-box, proxy ports, Cloudflare Tunnel routes, DNS, or TLS configuration.
- Preserve unrelated working-tree changes; do not stage, commit, or push unrelated user changes.

## Review Focus

1. Missing, expired, or failed Turnstile challenge must not invoke password sign-in, signup, or OTP resend; pin in `LoginPage.test.ts` and `TurnstileChallenge.test.ts`.
2. Wrong/expired OTP and resend errors must remain on the code-entry step with an actionable message; pin in `LoginPage.test.ts` and `vueAuthService.test.ts`.
3. A signed-in but unapproved account must not enter any `/ops/**` route; pin in `router.test.ts` and `OperatorAccessPendingPage.test.ts`.
4. An RPC error or allowlist removal must fail closed; pin the status behavior in `vueAuthService.test.ts`, route behavior in `router.test.ts`, and SQL permissions in `tomato_dashboard_access_test.sql`.
5. Missing sitekey or a Turnstile script/network error must leave authentication actions unavailable rather than silently bypassing CAPTCHA; pin in `TurnstileChallenge.test.ts` and `LoginPage.test.ts`.

## File Map

- `supabase/migrations/20261130120000_public_operator_access_status.sql`: add a caller-only operator status RPC with fixed search path and restricted execute grants.
- `supabase/tests/tomato_dashboard_access_test.sql`: assert the new RPC's permission boundary and allowlist behavior.
- `web/src/features/auth/vueAuthService.ts` and `.test.ts`: add CAPTCHA-aware Supabase Auth methods plus fail-closed operator status state.
- `web/src/app/router.ts` and `.test.ts`: guard operator routes and route unapproved users to the pending-approval page.
- `web/src/features/auth/OperatorAccessPendingPage.vue` and `.test.ts`: show approval status and support an explicit permission recheck.
- `web/src/features/auth/TurnstileChallenge.vue` and `.test.ts`: load/render/reset the Cloudflare widget and surface token/expiry/failure states.
- `web/src/features/auth/LoginPage.vue`, `login.css`, and `LoginPage.test.ts`: preserve existing password login and add themed signup plus six-digit email verification.
- `web/src/features/dashboard/DashboardPage.test.ts`: pin the existing demo masthead's `/ops/login` entry; `DashboardMasthead.vue` already contains this link and should not gain a duplicate.
- `web/.env.example`: document the public Turnstile sitekey variable without any secret.
- `supabase/config.toml`: enable local email signup/confirmation for the OTP flow; production CAPTCHA and SMTP remain hosted-project settings.
- `docs/deployment/turnstile-auth-setup.md`: document Cloudflare/Supabase production settings and manual allowlist approval.

---

### Task 1: Expose caller-only operator status safely

**Files:**
- Create: `supabase/migrations/20261130120000_public_operator_access_status.sql`
- Modify/Test: `supabase/tests/tomato_dashboard_access_test.sql`

**Interfaces:**
- Produces: `public.current_user_is_operator() returns boolean`; it takes no caller-supplied user ID, returns false without `auth.uid()`, is `STABLE SECURITY DEFINER`, fixes `search_path = pg_catalog`, revokes `PUBLIC`/`anon`, and grants execute only to `authenticated`.

- [ ] **Step 1: Add failing pgTAP assertions** for function existence, fixed-path `SECURITY DEFINER`, no `PUBLIC`/`anon` execute grant, authenticated execute grant, false for a signed-in non-operator, and true for the fixture allowlisted operator; update the test plan count.
- [ ] **Step 2: Run `supabase test db`** and verify the new assertions fail because the RPC does not yet exist.
- [ ] **Step 3: Add the RPC migration** as defined in the interface; do not alter existing RLS policies or `private.is_operator()`.
- [ ] **Step 4: Run `supabase test db`** and verify the access test and all other SQL tests pass.

### Task 2: Extend the auth service for CAPTCHA, OTP, and authorization state

**Files:**
- Modify: `web/src/features/auth/vueAuthService.ts`
- Test: `web/src/features/auth/vueAuthService.test.ts`

**Interfaces:**
- Produces `OperatorAccessStatus = 'unknown' | 'allowed' | 'pending' | 'unavailable'`.
- `AuthService.signIn(email: string, password: string, captchaToken: string): Promise<void>`.
- `AuthService.signUp(email: string, password: string, captchaToken: string): Promise<void>`.
- `AuthService.resendSignupCode(email: string, captchaToken: string): Promise<void>`.
- `AuthService.verifySignupCode(email: string, code: string): Promise<void>`; it calls `verifyOtp` with `type: 'signup'`.
- `AuthService.operatorAccessStatus: ComputedRef<OperatorAccessStatus>` and `refreshOperatorAccess(): Promise<OperatorAccessStatus>`; RPC failures become `unavailable`, never `allowed`.

- [ ] **Step 1: Add failing service tests** asserting the CAPTCHA token is forwarded to password sign-in, signup, and OTP resend; signup verification uses `type: 'signup'`; allowlist results map to `allowed`/`pending`; RPC failures map to `unavailable`.
- [ ] **Step 2: Run `cd web && npm run test -- src/features/auth/vueAuthService.test.ts`** and confirm the new behavior fails.
- [ ] **Step 3: Implement the methods and status state** in `vueAuthService.ts`, resetting authorization status on sign-in/sign-out/session changes and failing closed on RPC errors.
- [ ] **Step 4: Re-run the focused auth-service tests** and verify all pass.

### Task 3: Enforce operator status in routing and provide a pending screen

**Files:**
- Modify: `web/src/app/router.ts`
- Test: `web/src/app/router.test.ts`
- Create: `web/src/features/auth/OperatorAccessPendingPage.vue`
- Test: `web/src/features/auth/OperatorAccessPendingPage.test.ts`
- Reuse styles: `web/src/features/auth/login.css`

**Interfaces:**
- Adds public route `/ops/access-pending`, which requires a session but not operator access.
- Any `/ops/**` route requires a session and `refreshOperatorAccess() === 'allowed'`; `pending` and `unavailable` remain outside the Ops shell.
- The pending page offers `重新检查权限` and `退出登录`; successful recheck routes to `/ops`.

- [ ] **Step 1: Add failing router tests** for unauthenticated redirect to `/ops/login`, signed-in pending/unavailable redirect to `/ops/access-pending`, allowlisted access to the requested Ops route, and a newly allowed pending session entering Ops after recheck.
- [ ] **Step 2: Run `cd web && npm run test -- src/app/router.test.ts`** and confirm the authorization cases fail.
- [ ] **Step 3: Add the route guard and pending page**; keep the page outside the `/ops` parent so the protected shell is never mounted for a pending account.
- [ ] **Step 4: Add pending-page tests** for pending, unavailable/retry, successful recheck, and sign-out behavior.
- [ ] **Step 5: Run both focused router and pending-page tests** and verify they pass.

### Task 4: Build a fail-closed Cloudflare Turnstile widget

**Files:**
- Create: `web/src/features/auth/TurnstileChallenge.vue`
- Test: `web/src/features/auth/TurnstileChallenge.test.ts`
- Modify: `web/.env.example`

**Interfaces:**
- Reads only `VITE_TURNSTILE_SITE_KEY` as a public sitekey.
- Emits `verified(token)`, `expired`, and `error`; exposes a reset action after a token is consumed.
- Loads the official explicit-render script from `https://challenges.cloudflare.com/turnstile/v0/api.js`; removes listeners/widget on unmount.
- With no sitekey, script error, timeout, or expired token, emits no usable token and displays an accessible recovery message.

- [ ] **Step 1: Add failing component tests** for successful render/token, expired token reset, missing sitekey, script failure, and unmount cleanup.
- [ ] **Step 2: Run `cd web && npm run test -- src/features/auth/TurnstileChallenge.test.ts`** and confirm the new cases fail.
- [ ] **Step 3: Implement the widget component** using explicit render callbacks and accessible status text; do not include the secret key.
- [ ] **Step 4: Add `VITE_TURNSTILE_SITE_KEY=` to `web/.env.example`** and verify the focused component tests pass.

### Task 5: Add themed email-code registration to the existing login page

**Files:**
- Modify: `web/src/features/auth/LoginPage.vue`
- Modify: `web/src/features/auth/login.css`
- Test: `web/src/features/auth/LoginPage.test.ts`
- Test: `web/src/features/dashboard/DashboardPage.test.ts`

**Interfaces:**
- The card has `登录` and `申请运维账号` tabs. Existing login remains email/password plus a fresh Turnstile token.
- Signup asks for email, password, password confirmation, and Turnstile; successful signup requests a Supabase email OTP and switches to a six-digit code entry.
- Code verification uses `verifySignupCode(email, code)`; resend requires a new Turnstile token. Successful verification routes to `/ops/access-pending` unless the route guard discovers authorization.
- Auth errors and OTP resend/verification states use Chinese copy; code input uses `inputmode="numeric"`, accepts exactly six digits, and preserves leading zeroes.

- [ ] **Step 1: Add failing login-page tests** for tabs, challenge-required login, token forwarding, signup validation, OTP request/verify, resend, and visible pending-approval copy; retain the existing five-second router wait assertion already present in the dirty test file.
- [ ] **Step 2: Run `cd web && npm run test -- src/features/auth/LoginPage.test.ts`** and confirm the new cases fail.
- [ ] **Step 3: Implement signup and OTP states in `LoginPage.vue`** and wire `TurnstileChallenge` to password login, signup, and resend only.
- [ ] **Step 4: Refine `login.css`** with the approved forest/leaf/paper palette, existing split layout, responsive single-column flow, visible keyboard focus, and reduced-motion behavior.
- [ ] **Step 5: Add an assertion in `DashboardPage.test.ts`** that the demo masthead exposes the existing `/ops/login` link; do not duplicate or relocate the current entry.
- [ ] **Step 6: Run focused auth/dashboard tests and `cd web && npx stylelint src/features/auth/login.css`**; verify pass and no unintended visual regressions.

### Task 6: Configure local OTP development and document production setup

**Files:**
- Modify: `supabase/config.toml`
- Create: `docs/deployment/turnstile-auth-setup.md`

- [ ] **Step 1: Update local Supabase Auth settings** to allow email signup and require email confirmation; retain the existing six-digit OTP length and local SMTP/Inbucket behavior. Keep production secret values out of the config.
- [ ] **Step 2: Write the production setup guide** with exact Cloudflare widget hostname/sitekey steps, Supabase CAPTCHA provider=`turnstile` and secret configuration, signup/email-confirmation and SMTP/template steps, allowed redirect URL, and operator approval/removal SQL using the user's Auth UUID.
- [ ] **Step 3: Review the guide and config** to ensure no real Turnstile secret, service-role key, or automatic allowlist grant is present.

### Task 7: End-to-end verification and visual review

**Files:**
- No additional product files unless verification exposes a defect.

- [ ] **Step 1: Run `cd web && npm run test`** and verify the full Vitest suite passes.
- [ ] **Step 2: Run `cd web && npm run build && npm run lint`** and verify typecheck, production build, ESLint, and configured Stylelint checks pass.
- [ ] **Step 3: Run `supabase test db`** and verify the full pgTAP suite passes.
- [ ] **Step 4: Start the local app with a test Turnstile key and use Playwright** to inspect desktop and mobile login/register/pending states; verify keyboard focus, no horizontal overflow, and no console errors. Do not enter production credentials or change the deployed server during this check.
- [ ] **Step 5: Re-read this plan and the spec** and check every acceptance criterion; report any production-only configuration still requiring the user's dashboard action.

## Plan Self-Review

- **Spec coverage:** entry retention, password login, Turnstile, OTP signup/verification/resend, pending authorization, fail-closed routing, DB allowlist RPC, production configuration, SMTP, and no proxy/Tunnel changes are assigned to Tasks 1–7.
- **Step scan:** each implementation task starts with a failing test, adds the smallest implementation, and runs the relevant focused test; SQL and external configuration have explicit validation steps.
- **Type consistency:** route checks consume `AuthService.refreshOperatorAccess()` and its `OperatorAccessStatus`; UI calls the same auth-service methods; the database RPC has no caller-supplied identity argument.
- **Review focus:** missing/expired CAPTCHA, OTP failures/rate limits, pending authorization, RPC errors/revocation, and missing Turnstile configuration each map to named tests above.
- **Proportion:** tasks are separated by independently reviewable auth boundaries without introducing a new identity provider, admin console, or custom OTP backend.
