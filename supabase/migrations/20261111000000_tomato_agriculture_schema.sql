create table if not exists public.greenhouses (
  id uuid primary key default gen_random_uuid (),
  code text not null unique,
  name text not null,
  province text not null,
  city text not null,
  crop text not null,
  area_m2 numeric(10, 2),
  responsible_person text not null,
  created_at timestamptz not null default now(),
  constraint greenhouses_area_m2_positive check (area_m2 is null or area_m2 > 0)
);

create table if not exists public.devices (
  id uuid primary key default gen_random_uuid (),
  greenhouse_id uuid not null references public.greenhouses (id) on delete cascade,
  code text not null unique,
  name text not null,
  device_type text not null,
  protocol text not null,
  hardware_model text not null,
  gateway_id uuid references public.devices (id) on delete set null,
  status text not null default 'offline',
  signal_strength_dbm smallint,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  constraint devices_type_valid check (device_type in ('gateway', 'sensor_node')),
  constraint devices_protocol_valid check (protocol in ('ethernet', 'zigbee')),
  constraint devices_status_valid check (status in ('online', 'offline', 'maintenance')),
  constraint devices_signal_strength_valid check (signal_strength_dbm is null or signal_strength_dbm between -120 and 0),
  constraint devices_gateway_not_self check (gateway_id is null or gateway_id <> id),
  constraint devices_gateway_has_no_parent check (device_type <> 'gateway' or gateway_id is null)
);

create or replace function public.enforce_device_gateway_type ()
  returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
declare
  parent_device_type text;
begin
  if new.gateway_id is not null then
    select
      device.device_type
    into
      parent_device_type
    from
      public.devices as device
    where
      device.id = new.gateway_id
    for update;
    if parent_device_type is distinct from 'gateway' then
      raise exception
        using errcode = '23514', message = 'gateway_id must reference a gateway device';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.device_type <> 'gateway' and exists (
    select
      1
    from
      public.devices as child
    where
      child.gateway_id = new.id) then
    raise exception
      using errcode = '23514', message = 'device type cannot change while gateway sensor nodes reference it';
  end if;
  return new;
end;
$$;

drop trigger if exists devices_gateway_type_check on public.devices;

create trigger devices_gateway_type_check
  before insert or update of gateway_id,
  device_type on public.devices for each row
  execute function public.enforce_device_gateway_type ();

create table if not exists public.sensor_readings (
  id uuid primary key default gen_random_uuid (),
  device_id uuid not null references public.devices (id) on delete cascade,
  metric text not null,
  value numeric(12, 2) not null,
  unit text not null,
  recorded_at timestamptz not null,
  received_at timestamptz not null default now(),
  quality text not null default 'good',
  constraint sensor_readings_metric_valid check (metric in ('air_temperature', 'air_humidity', 'soil_moisture', 'light_intensity')),
  constraint sensor_readings_unit_matches_metric check ((metric = 'air_temperature' and unit = '°C') or (metric in ('air_humidity', 'soil_moisture') and unit = '%') or (metric = 'light_intensity' and unit = 'lx')),
  constraint sensor_readings_quality_valid check (quality in ('good', 'suspect', 'invalid')),
  constraint sensor_readings_device_metric_recorded_key unique (device_id, metric, recorded_at)
);

create index if not exists sensor_readings_device_metric_recorded_idx on public.sensor_readings (device_id, metric, recorded_at desc);

create table if not exists public.alarms (
  id uuid primary key default gen_random_uuid (),
  greenhouse_id uuid not null references public.greenhouses (id) on delete cascade,
  device_id uuid references public.devices (id) on delete set null,
  metric text not null,
  severity text not null,
  title text not null,
  details text not null,
  actual_value numeric(12, 2) not null,
  threshold_value numeric(12, 2) not null,
  status text not null default 'open',
  opened_at timestamptz not null,
  acknowledged_at timestamptz,
  acknowledged_by text,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  constraint alarms_metric_valid check (metric in ('air_temperature', 'air_humidity', 'soil_moisture', 'light_intensity')),
  constraint alarms_severity_valid check (severity in ('info', 'warning', 'critical')),
  constraint alarms_status_valid check (status in ('open', 'acknowledged', 'resolved')),
  constraint alarms_state_consistent check ((status = 'open' and acknowledged_at is null and acknowledged_by is null and resolved_at is null) or (status = 'acknowledged' and acknowledged_at is not null and acknowledged_by is not null and resolved_at is null) or (status = 'resolved' and resolved_at is not null)),
  constraint alarms_acknowledged_after_open check (acknowledged_at is null or acknowledged_at >= opened_at),
  constraint alarms_resolved_after_open check (resolved_at is null or resolved_at >= opened_at)
);

alter table public.greenhouses enable row level security;

alter table public.devices enable row level security;

alter table public.sensor_readings enable row level security;

alter table public.alarms enable row level security;

revoke all privileges on table public.greenhouses from anon, authenticated;

revoke all privileges on table public.devices from anon, authenticated;

revoke all privileges on table public.sensor_readings from anon, authenticated;

revoke all privileges on table public.alarms from anon, authenticated;

grant select on table public.greenhouses to anon, authenticated;

grant select on table public.devices to anon, authenticated;

grant select on table public.sensor_readings to anon, authenticated;

grant select on table public.alarms to anon, authenticated;

drop policy if exists demo_read_greenhouses on public.greenhouses;

create policy demo_read_greenhouses on public.greenhouses
  for select to anon, authenticated
  using (true);

drop policy if exists demo_read_devices on public.devices;

create policy demo_read_devices on public.devices
  for select to anon, authenticated
  using (true);

drop policy if exists demo_read_sensor_readings on public.sensor_readings;

create policy demo_read_sensor_readings on public.sensor_readings
  for select to anon, authenticated
  using (true);

drop policy if exists demo_read_alarms on public.alarms;

create policy demo_read_alarms on public.alarms
  for select to anon, authenticated
  using (true);
