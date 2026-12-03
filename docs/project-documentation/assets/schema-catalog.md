# 数据字段目录（从本地迁移提取）

【已实现】以下为迁移中的 CREATE TABLE / ADD COLUMN 声明，不是在线数据库内省结果。默认值是首次声明值；后续约束和函数覆盖见第 06 章。生成器只读 SQL，不执行迁移。

## public.greenhouses

| 字段 | SQL 定义 | 首次定义迁移 |
| --- | --- | --- |
| `id` | `uuid primary key default gen_random_uuid ()` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `code` | `text not null unique` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `name` | `text not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `province` | `text not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `city` | `text not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `crop` | `text not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `area_m2` | `numeric(10, 2)` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `responsible_person` | `text not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `created_at` | `timestamptz not null default now()` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `is_demo` | `boolean not null default false` | [20261112000000_tomato_dashboard_access_security.sql](../../../supabase/migrations/20261112000000_tomato_dashboard_access_security.sql) |
| `total_span_m` | `numeric(8, 3) not null default 9.0` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `usable_width_m` | `numeric(8, 3) not null default 8.2` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `length_m` | `numeric(8, 3) not null default 80.0` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `rear_wall_height_m` | `numeric(8, 3) not null default 3.0` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `front_eave_height_m` | `numeric(8, 3) not null default 1.5` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `ridge_height_m` | `numeric(8, 3) not null default 5.3` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `crop_canopy_height_m` | `numeric(8, 3) not null default 1.8` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `plant_rows_per_bed` | `integer not null default 2` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `plant_row_spacing_m` | `numeric(8, 3) not null default 0.4` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `plant_spacing_m` | `numeric(8, 3) not null default 0.3` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `geometry_is_estimate` | `boolean not null default true` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `updated_at` | `timestamptz not null default now()` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `bed_count` | `integer not null default 6` | [20261118000001_tomato_cultivation_dimensions.sql](../../../supabase/migrations/20261118000001_tomato_cultivation_dimensions.sql) |
| `bed_width_m` | `numeric(8, 3) not null default 0.7` | [20261118000001_tomato_cultivation_dimensions.sql](../../../supabase/migrations/20261118000001_tomato_cultivation_dimensions.sql) |
| `bed_height_m` | `numeric(8, 3) not null default 0.15` | [20261118000001_tomato_cultivation_dimensions.sql](../../../supabase/migrations/20261118000001_tomato_cultivation_dimensions.sql) |
| `rear_aisle_width_m` | `numeric(8, 3) not null default 1.2` | [20261118000001_tomato_cultivation_dimensions.sql](../../../supabase/migrations/20261118000001_tomato_cultivation_dimensions.sql) |
| `inter_bed_aisle_width_m` | `numeric(8, 3) not null default 0.5` | [20261118000001_tomato_cultivation_dimensions.sql](../../../supabase/migrations/20261118000001_tomato_cultivation_dimensions.sql) |
| `front_vent_reserve_width_m` | `numeric(8, 3) not null default 0.3` | [20261118000001_tomato_cultivation_dimensions.sql](../../../supabase/migrations/20261118000001_tomato_cultivation_dimensions.sql) |

## public.devices

| 字段 | SQL 定义 | 首次定义迁移 |
| --- | --- | --- |
| `id` | `uuid primary key default gen_random_uuid ()` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `greenhouse_id` | `uuid not null references public.greenhouses (id) on delete cascade` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `code` | `text not null unique` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `name` | `text not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `device_type` | `text not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `protocol` | `text not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `hardware_model` | `text not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `gateway_id` | `uuid references public.devices (id) on delete set null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `status` | `text not null default 'offline'` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `signal_strength_dbm` | `smallint` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `last_seen_at` | `timestamptz` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `created_at` | `timestamptz not null default now()` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `actuator_type` | `text` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `status_source` | `text not null default 'inventory'` | [20261119000001_tomato_simulated_telemetry.sql](../../../supabase/migrations/20261119000001_tomato_simulated_telemetry.sql) |

## public.sensor_readings

| 字段 | SQL 定义 | 首次定义迁移 |
| --- | --- | --- |
| `id` | `uuid primary key default gen_random_uuid ()` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `device_id` | `uuid not null references public.devices (id) on delete cascade` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `metric` | `text not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `value` | `numeric(12, 2) not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `unit` | `text not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `recorded_at` | `timestamptz not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `received_at` | `timestamptz not null default now()` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `quality` | `text not null default 'good'` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `ingest_source` | `text not null default 'seed'` | [20261113000000_tomato_mqtt_ingestion.sql](../../../supabase/migrations/20261113000000_tomato_mqtt_ingestion.sql) |

## public.alarms

| 字段 | SQL 定义 | 首次定义迁移 |
| --- | --- | --- |
| `id` | `uuid primary key default gen_random_uuid ()` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `greenhouse_id` | `uuid not null references public.greenhouses (id) on delete cascade` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `device_id` | `uuid references public.devices (id) on delete set null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `metric` | `text not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `severity` | `text not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `title` | `text not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `details` | `text not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `actual_value` | `numeric(12, 2) not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `threshold_value` | `numeric(12, 2) not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `status` | `text not null default 'open'` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `opened_at` | `timestamptz not null` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `acknowledged_at` | `timestamptz` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `acknowledged_by` | `text` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `resolved_at` | `timestamptz` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `created_at` | `timestamptz not null default now()` | [20261111000000_tomato_agriculture_schema.sql](../../../supabase/migrations/20261111000000_tomato_agriculture_schema.sql) |
| `source` | `text not null default 'rule'` | [20261202000000_simulated_alarm_lifecycle.sql](../../../supabase/migrations/20261202000000_simulated_alarm_lifecycle.sql) |
| `deleted_at` | `timestamptz` | [20261202000000_simulated_alarm_lifecycle.sql](../../../supabase/migrations/20261202000000_simulated_alarm_lifecycle.sql) |
| `deleted_by` | `uuid` | [20261202000000_simulated_alarm_lifecycle.sql](../../../supabase/migrations/20261202000000_simulated_alarm_lifecycle.sql) |

## private.operator_allowlist

| 字段 | SQL 定义 | 首次定义迁移 |
| --- | --- | --- |
| `user_id` | `uuid primary key` | [20261112000000_tomato_dashboard_access_security.sql](../../../supabase/migrations/20261112000000_tomato_dashboard_access_security.sql) |

## public.greenhouse_zones

| 字段 | SQL 定义 | 首次定义迁移 |
| --- | --- | --- |
| `id` | `uuid primary key default gen_random_uuid()` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `greenhouse_id` | `uuid not null references public.greenhouses(id) on delete cascade` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `code` | `text not null` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `name` | `text not null` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `zone_type` | `text not null` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `x_start_m` | `numeric(8, 3) not null default 0` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `y_start_m` | `numeric(8, 3) not null` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `length_m` | `numeric(8, 3) not null` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `width_m` | `numeric(8, 3) not null` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `height_m` | `numeric(8, 3) not null` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `display_order` | `integer not null` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `is_estimate` | `boolean not null default true` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `created_at` | `timestamptz not null default now()` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |

## public.device_placements

| 字段 | SQL 定义 | 首次定义迁移 |
| --- | --- | --- |
| `device_id` | `uuid primary key` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `greenhouse_id` | `uuid not null` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `zone_id` | `uuid` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `x_m` | `numeric(8, 3)` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `y_m` | `numeric(8, 3)` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `z_m` | `numeric(8, 3)` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `height_reference` | `text not null` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `position_source` | `text not null default 'auto'` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `placement_status` | `text not null default 'proposed'` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `location_note` | `text not null default ''` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `updated_at` | `timestamptz not null default now()` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |

## public.device_sensor_channels

| 字段 | SQL 定义 | 首次定义迁移 |
| --- | --- | --- |
| `id` | `uuid primary key default gen_random_uuid()` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `device_id` | `uuid not null references public.devices(id) on delete cascade` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `channel_code` | `text not null` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `metric` | `text not null` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `unit` | `text not null` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `offset_x_m` | `numeric(8, 3) not null default 0` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `offset_y_m` | `numeric(8, 3) not null default 0` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `offset_z_m` | `numeric(8, 3) not null default 0` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `height_reference` | `text not null` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |
| `created_at` | `timestamptz not null default now()` | [20261118000000_tomato_greenhouse_spatial_model.sql](../../../supabase/migrations/20261118000000_tomato_greenhouse_spatial_model.sql) |

## private.operator_admin_allowlist

| 字段 | SQL 定义 | 首次定义迁移 |
| --- | --- | --- |
| `user_id` | `uuid primary key references auth.users (id) on delete cascade` | [20261201000000_operator_account_review.sql](../../../supabase/migrations/20261201000000_operator_account_review.sql) |
| `created_at` | `timestamptz not null default pg_catalog.now ()` | [20261201000000_operator_account_review.sql](../../../supabase/migrations/20261201000000_operator_account_review.sql) |

## private.operator_access_reviews

| 字段 | SQL 定义 | 首次定义迁移 |
| --- | --- | --- |
| `review_id` | `bigint generated always as identity primary key` | [20261201000000_operator_account_review.sql](../../../supabase/migrations/20261201000000_operator_account_review.sql) |
| `user_id` | `uuid not null references auth.users (id) on delete cascade` | [20261201000000_operator_account_review.sql](../../../supabase/migrations/20261201000000_operator_account_review.sql) |
| `status` | `text not null check (status in ('pending', 'approved', 'rejected'))` | [20261201000000_operator_account_review.sql](../../../supabase/migrations/20261201000000_operator_account_review.sql) |
| `reviewed_by` | `uuid not null` | [20261201000000_operator_account_review.sql](../../../supabase/migrations/20261201000000_operator_account_review.sql) |
| `reviewed_at` | `timestamptz not null default pg_catalog.now ()` | [20261201000000_operator_account_review.sql](../../../supabase/migrations/20261201000000_operator_account_review.sql) |
