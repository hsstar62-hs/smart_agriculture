alter table public.greenhouses
  add column if not exists is_demo boolean not null default false;

update
  public.greenhouses
set
  is_demo = true
where
  code = 'YC-TOMATO-01';

create schema if not exists private;

revoke all on schema private from public, anon, authenticated;

grant usage on schema private to authenticated;

create table if not exists private.operator_allowlist (
  user_id uuid primary key
);

alter table private.operator_allowlist enable row level security;

revoke all on table private.operator_allowlist from public, anon, authenticated;

create or replace function private.is_operator ()
  returns boolean
  language sql
  stable
  security definer
  set search_path = pg_catalog
  as $function$
  select
    exists (
      select
        1
      from
        private.operator_allowlist as
        operator
      where
        operator.user_id = auth.uid ()
);
$function$;

revoke all on function private.is_operator () from public, anon, authenticated;

grant execute on function private.is_operator () to authenticated;

revoke all privileges on table public.greenhouses from public, anon, authenticated;

revoke all privileges on table public.devices from public, anon, authenticated;

revoke all privileges on table public.sensor_readings from public, anon, authenticated;

revoke all privileges on table public.alarms from public, anon, authenticated;

grant select on table public.greenhouses to anon, authenticated;

grant select on table public.devices to anon, authenticated;

grant select on table public.sensor_readings to anon, authenticated;

grant select on table public.alarms to anon, authenticated;

drop policy if exists demo_read_greenhouses on public.greenhouses;

drop policy if exists operator_read_greenhouses on public.greenhouses;

create policy demo_read_greenhouses on public.greenhouses
  for select to anon, authenticated
  using (is_demo);

create policy operator_read_greenhouses on public.greenhouses
  for select to authenticated
  using (private.is_operator ());

drop policy if exists demo_read_devices on public.devices;

drop policy if exists operator_read_devices on public.devices;

create policy demo_read_devices on public.devices
  for select to anon, authenticated
  using (exists (
    select
      1
    from
      public.greenhouses as greenhouse
    where
      greenhouse.id = devices.greenhouse_id
      and greenhouse.is_demo));

create policy operator_read_devices on public.devices
  for select to authenticated
  using (private.is_operator ());

drop policy if exists demo_read_sensor_readings on public.sensor_readings;

drop policy if exists operator_read_sensor_readings on public.sensor_readings;

create policy demo_read_sensor_readings on public.sensor_readings
  for select to anon, authenticated
  using (exists (
    select
      1
    from
      public.devices as device
      join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
    where
      device.id = sensor_readings.device_id
      and greenhouse.is_demo));

create policy operator_read_sensor_readings on public.sensor_readings
  for select to authenticated
  using (private.is_operator ());

drop policy if exists demo_read_alarms on public.alarms;

drop policy if exists operator_read_alarms on public.alarms;

create policy demo_read_alarms on public.alarms
  for select to anon, authenticated
  using (exists (
    select
      1
    from
      public.greenhouses as greenhouse
    where
      greenhouse.id = alarms.greenhouse_id
      and greenhouse.is_demo));

create policy operator_read_alarms on public.alarms
  for select to authenticated
  using (private.is_operator ());

create or replace function public.acknowledge_alarm (p_alarm_id uuid)
  returns void
  language plpgsql
  security definer
  set search_path = pg_catalog
  as $function$
declare
  alarm_status text;
begin
  if auth.uid () is null or not private.is_operator () then
    raise exception
      using errcode = '42501', message = 'operator access required';
  end if;
  select
    alarm.status
  into
    alarm_status
  from
    public.alarms as alarm
  where
    alarm.id = p_alarm_id
  for update;
  if not found then
    raise exception
      using errcode = 'P0001', message = 'alarm not found';
  end if;
  if alarm_status <> 'open' then
    raise exception
      using errcode = 'P0001', message = 'alarm must be open before acknowledgement';
  end if;
  update
    public.alarms
  set
    status = 'acknowledged',
    acknowledged_at = now(),
    acknowledged_by = '运维账号'
  where
    id = p_alarm_id;
end;
$function$;

create or replace function public.resolve_alarm (p_alarm_id uuid)
  returns void
  language plpgsql
  security definer
  set search_path = pg_catalog
  as $function$
declare
  alarm_status text;
begin
  if auth.uid () is null or not private.is_operator () then
    raise exception
      using errcode = '42501', message = 'operator access required';
  end if;
  select
    alarm.status
  into
    alarm_status
  from
    public.alarms as alarm
  where
    alarm.id = p_alarm_id
  for update;
  if not found then
    raise exception
      using errcode = 'P0001', message = 'alarm not found';
  end if;
  if alarm_status <> 'acknowledged' then
    raise exception
      using errcode = 'P0001', message = 'alarm must be acknowledged before resolution';
  end if;
  update
    public.alarms
  set
    status = 'resolved',
    resolved_at = now()
  where
    id = p_alarm_id;
end;
$function$;

revoke all on function public.acknowledge_alarm (uuid) from public, anon, authenticated;

revoke all on function public.resolve_alarm (uuid) from public, anon, authenticated;

grant execute on function public.acknowledge_alarm (uuid) to authenticated;

grant execute on function public.resolve_alarm (uuid) to authenticated;
