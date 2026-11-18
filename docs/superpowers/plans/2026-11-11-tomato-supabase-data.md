# Tomato Supabase Data Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task with verification checkpoints.

**Goal:** Create a read-only public demo dataset for the Yuncheng tomato greenhouse in the linked Supabase project.

**Architecture:** A versioned SQL migration creates four relational tables, constraints, indexes, and SELECT-only RLS policies. `supabase/seed.sql` upserts synthetic greenhouse, gateway, STM32 node, hourly measurement, and alarm rows; the remote project receives the changes only after local tests and a reviewed dry-run.

**Tech Stack:** Supabase CLI 3.1+, PostgreSQL 17, pgTAP, SQL migrations and seed files.

**Spec:** `docs/superpowers/specs/2026-11-11-tomato-supabase-data-design.md`

## Global Constraints

- “本次按开发/演示项目执行。”
- “本次数据全部为模拟值，不填入真实人员姓名、电话、精确地理位置或现场设备凭证。”
- “四张表均启用 RLS。”
- “`anon` 与 `authenticated` 仅获 SELECT 权限，并各自只拥有对应的 SELECT RLS 策略；匿名写入和修改一律拒绝。”
- “迁移和种子均须可重复运行，不得清空或重置远端数据库。”
- “禁止使用远端 `db reset`。”
- Use the local project identity `郝帅 <hs/star.62@gmail.com>` only for repository commits; never store Supabase credentials in Git.

---

### Task 1: Add Failing Schema and Access Tests

**Files:**
- Create: `supabase/tests/tomato_schema_test.sql`

**Interfaces:**
- Consumes: the four public tables and their read-only policies from the approved spec.
- Produces: pgTAP assertions for table existence, RLS, public read access, and public write denial.

- [x] **Step 1: Write the failing schema test**

```sql
begin;
select plan(18);

select has_table('public', 'greenhouses', 'greenhouses exists');
select has_table('public', 'devices', 'devices exists');
select has_table('public', 'sensor_readings', 'sensor_readings exists');
select has_table('public', 'alarms', 'alarms exists');

select ok(coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.greenhouses')), false), 'RLS enabled on greenhouses');
select ok(coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.devices')), false), 'RLS enabled on devices');
select ok(coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.sensor_readings')), false), 'RLS enabled on sensor_readings');
select ok(coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.alarms')), false), 'RLS enabled on alarms');

select ok(exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'greenhouses' and policyname = 'demo_read_greenhouses' and cmd = 'SELECT' and roles @> array['anon'::name, 'authenticated'::name] and qual = 'true'), 'greenhouses has demo read policy');
select ok(exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'devices' and policyname = 'demo_read_devices' and cmd = 'SELECT' and roles @> array['anon'::name, 'authenticated'::name] and qual = 'true'), 'devices has demo read policy');
select ok(exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'sensor_readings' and policyname = 'demo_read_sensor_readings' and cmd = 'SELECT' and roles @> array['anon'::name, 'authenticated'::name] and qual = 'true'), 'sensor_readings has demo read policy');
select ok(exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'alarms' and policyname = 'demo_read_alarms' and cmd = 'SELECT' and roles @> array['anon'::name, 'authenticated'::name] and qual = 'true'), 'alarms has demo read policy');

select ok(coalesce(has_table_privilege('anon', to_regclass('public.greenhouses'), 'SELECT'), false) and coalesce(has_table_privilege('authenticated', to_regclass('public.greenhouses'), 'SELECT'), false) and not coalesce(has_table_privilege('anon', to_regclass('public.greenhouses'), 'INSERT'), false) and not coalesce(has_table_privilege('authenticated', to_regclass('public.greenhouses'), 'INSERT'), false) and not coalesce(has_table_privilege('anon', to_regclass('public.greenhouses'), 'UPDATE'), false) and not coalesce(has_table_privilege('authenticated', to_regclass('public.greenhouses'), 'UPDATE'), false) and not coalesce(has_table_privilege('anon', to_regclass('public.greenhouses'), 'DELETE'), false) and not coalesce(has_table_privilege('authenticated', to_regclass('public.greenhouses'), 'DELETE'), false), 'public roles are read-only on greenhouses');
select ok(coalesce(has_table_privilege('anon', to_regclass('public.devices'), 'SELECT'), false) and coalesce(has_table_privilege('authenticated', to_regclass('public.devices'), 'SELECT'), false) and not coalesce(has_table_privilege('anon', to_regclass('public.devices'), 'INSERT'), false) and not coalesce(has_table_privilege('authenticated', to_regclass('public.devices'), 'INSERT'), false) and not coalesce(has_table_privilege('anon', to_regclass('public.devices'), 'UPDATE'), false) and not coalesce(has_table_privilege('authenticated', to_regclass('public.devices'), 'UPDATE'), false) and not coalesce(has_table_privilege('anon', to_regclass('public.devices'), 'DELETE'), false) and not coalesce(has_table_privilege('authenticated', to_regclass('public.devices'), 'DELETE'), false), 'public roles are read-only on devices');
select ok(coalesce(has_table_privilege('anon', to_regclass('public.sensor_readings'), 'SELECT'), false) and coalesce(has_table_privilege('authenticated', to_regclass('public.sensor_readings'), 'SELECT'), false) and not coalesce(has_table_privilege('anon', to_regclass('public.sensor_readings'), 'INSERT'), false) and not coalesce(has_table_privilege('authenticated', to_regclass('public.sensor_readings'), 'INSERT'), false) and not coalesce(has_table_privilege('anon', to_regclass('public.sensor_readings'), 'UPDATE'), false) and not coalesce(has_table_privilege('authenticated', to_regclass('public.sensor_readings'), 'UPDATE'), false) and not coalesce(has_table_privilege('anon', to_regclass('public.sensor_readings'), 'DELETE'), false) and not coalesce(has_table_privilege('authenticated', to_regclass('public.sensor_readings'), 'DELETE'), false), 'public roles are read-only on sensor_readings');
select ok(coalesce(has_table_privilege('anon', to_regclass('public.alarms'), 'SELECT'), false) and coalesce(has_table_privilege('authenticated', to_regclass('public.alarms'), 'SELECT'), false) and not coalesce(has_table_privilege('anon', to_regclass('public.alarms'), 'INSERT'), false) and not coalesce(has_table_privilege('authenticated', to_regclass('public.alarms'), 'INSERT'), false) and not coalesce(has_table_privilege('anon', to_regclass('public.alarms'), 'UPDATE'), false) and not coalesce(has_table_privilege('authenticated', to_regclass('public.alarms'), 'UPDATE'), false) and not coalesce(has_table_privilege('anon', to_regclass('public.alarms'), 'DELETE'), false) and not coalesce(has_table_privilege('authenticated', to_regclass('public.alarms'), 'DELETE'), false), 'public roles are read-only on alarms');

select * from finish();
rollback;
```

- [x] **Step 2: Run it against the local Supabase database**

Run: `npm_config_cache=/tmp/supabase-npm-cache.UTDqn3 npx --yes supabase@latest start`

Run: `npm_config_cache=/tmp/supabase-npm-cache.UTDqn3 npx --yes supabase@latest test db`

Expected: the test runner reaches pgTAP. In the actual RED run, the existing local schema satisfied 16 checks and exactly the two new gateway-type assertions failed because the gateway invariant had not been created. A Docker or connection failure is an environment failure, not a valid RED result.

### Task 2: Create the Schema Migration

**Files:**
- Create: `supabase/migrations/20261111000000_tomato_agriculture_schema.sql`
- Test: `supabase/tests/tomato_schema_test.sql`

**Interfaces:**
- Consumes: four table contracts defined in the spec.
- Produces: `greenhouses`, `devices`, `sensor_readings`, and `alarms` with the documented constraints, indexes, and SELECT-only RLS policies.

- [x] **Step 1: Create the migration** with UUID primary keys; stable unique business codes for greenhouses/devices; foreign keys from devices and alarms to greenhouses; a self-reference from sensor nodes to gateways enforced by a trigger; a device/time-series foreign key; metric, device type, protocol, status, severity, and alarm-state CHECK constraints; a unique `(device_id, metric, recorded_at)` reading key; and a descending `(device_id, metric, recorded_at)` index.
- [x] **Step 2: Configure access** by enabling RLS on every table, revoking all table privileges from `anon` and `authenticated`, granting those roles SELECT only, and creating the four named SELECT policies with `USING (true)`.
- [x] **Step 3: Apply to the local database and verify GREEN**

Run: `npm_config_cache=/tmp/supabase-npm-cache.UTDqn3 npx --yes supabase@latest db push`

Run: `npm_config_cache=/tmp/supabase-npm-cache.UTDqn3 npx --yes supabase@latest test db`

Expected: all 18 schema/security assertions pass.

### Task 3: Add Repeatable Synthetic Seed Data

**Files:**
- Create: `supabase/seed.sql`
- Create: `supabase/tests/tomato_seed_test.sql`

**Interfaces:**
- Consumes: table names, codes, metrics, units, and relationships from the migration.
- Produces: one greenhouse, one gateway, three STM32 sensor nodes, 100 hourly readings over a 24-hour window, and one open low-soil-moisture alarm.

- [x] **Step 1: Write the failing seed test**

```sql
begin;
select plan(6);

select is((select count(*)::integer from public.greenhouses where code = 'YC-TOMATO-01'), 1, 'one demo greenhouse exists');
select is((select count(*)::integer from public.devices), 4, 'one gateway and three nodes exist');
select is((select count(*)::integer from public.devices where device_type <> 'gateway'), 3, 'three sensor nodes exist');
select is((select count(*)::integer from public.sensor_readings), 100, '100 hourly readings exist');
select is((select count(*)::integer from public.alarms where status = 'open' and metric = 'soil_moisture'), 1, 'one open soil moisture alarm exists');
select ok((select count(*) = count(distinct (device_id, metric, recorded_at)) from public.sensor_readings), 'reading event keys are unique');

select * from finish();
rollback;
```

- [x] **Step 2: Run the seed test before adding seed data**

Run: `npm_config_cache=/tmp/supabase-npm-cache.UTDqn3 npx --yes supabase@latest test db`

Expected: the seed assertions fail because the demo rows have not been inserted.

- [x] **Step 3: Implement the seed file** with upserts on greenhouse/device codes, 25 hourly timestamps from `date_trunc('hour', now()) - interval '24 hours'` through the current hour, two air metrics on `STM32-T01`, soil moisture on `STM32-T02`, light intensity on `STM32-T03`, and a fixed UUID for the open demo alarm. Remove only these four demo metrics outside the rolling 25-hour window and use the reading unique key for `ON CONFLICT`, so repeated seeds retain exactly 100 readings.
- [x] **Step 4: Apply locally and verify GREEN**

Run: `npm_config_cache=/tmp/supabase-npm-cache.UTDqn3 npx --yes supabase@latest db push --include-seed`

Run: `npm_config_cache=/tmp/supabase-npm-cache.UTDqn3 npx --yes supabase@latest test db`

Expected: all 18 schema/security assertions and all 6 seed assertions pass (24 total).

### Task 4: Preview and Apply to the Linked Demo Project

**Files:**
- Uses: `supabase/migrations/20261111000000_tomato_agriculture_schema.sql`
- Uses: `supabase/seed.sql`

**Interfaces:**
- Consumes: verified local migrations and seed data.
- Produces: the four tables and synthetic rows in project `ebsxgelffzaykdizmnnt`.

- [x] **Step 1: Preview remote changes** with `supabase db push --dry-run --remote --include-seed` after `supabase login` browser authorization. The preview targeted `ebsxgelffzaykdizmnnt` (`物联网智慧农业`, environment labeled `production`) and listed only `20261111000000_tomato_agriculture_schema.sql` plus `supabase/seed.sql`.
- [x] **Step 2: Inspect the preview and migration**. The remote database had none of the four business tables. The migration creates those tables, configures SELECT-only table grants, and replaces its named gateway trigger and SELECT policies; it contains no table/data drops or reset. The seed inserts the demo greenhouse, gateway, sensor nodes, readings, and alarm.
- [x] **Step 3: Apply migration and seed** with `supabase db push --include-seed --remote --yes` using the authenticated CLI session. CLI reported one migration and one seed file applied.
- [x] **Step 4: Verify remote records and access** with read-only remote queries: one greenhouse, four devices, 100 readings, and one open soil-moisture alarm; all four tables have RLS enabled and anon/authenticated have SELECT but not INSERT/UPDATE/DELETE; all four named SELECT policies exist. No remote reset was used.
