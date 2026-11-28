alter table public.devices
  add column if not exists status_source text not null default 'inventory';

alter table public.devices
  drop constraint if exists devices_status_source_valid;

alter table public.devices
  add constraint devices_status_source_valid check (status_source in ('inventory', 'mqtt', 'simulated'));

update public.devices
set status_source = case when last_seen_at is null then 'inventory' else 'mqtt' end;

alter table public.sensor_readings
  drop constraint if exists sensor_readings_ingest_source_valid;

alter table public.sensor_readings
  add constraint sensor_readings_ingest_source_valid check (ingest_source in ('seed', 'mqtt', 'simulated'));

create or replace function private.mark_mqtt_sensor_presence()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  if new.ingest_source = 'mqtt' then
    update public.devices
    set status_source = 'mqtt'
    where id = new.device_id
      and (last_seen_at is null or last_seen_at < new.recorded_at);
  end if;
  return new;
end;
$function$;

revoke all on function private.mark_mqtt_sensor_presence() from public, anon, authenticated;

drop trigger if exists sensor_readings_mark_mqtt_presence on public.sensor_readings;

create trigger sensor_readings_mark_mqtt_presence
  after insert or update of ingest_source on public.sensor_readings
  for each row execute function private.mark_mqtt_sensor_presence();

create or replace function public.ingest_gateway_status(
  p_greenhouse_code text,
  p_gateway_code text,
  p_reported_at timestamptz,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $function$
begin
  if p_status is null or p_status not in ('online', 'offline', 'maintenance') then
    raise exception using errcode = '22023', message = 'invalid gateway status';
  end if;
  if p_greenhouse_code is null or pg_catalog.btrim(p_greenhouse_code) = ''
    or p_gateway_code is null or pg_catalog.btrim(p_gateway_code) = ''
    or p_reported_at is null then
    raise exception using errcode = '22023', message = 'gateway status envelope is invalid';
  end if;

  update public.devices as gateway
  set status = case when gateway.last_seen_at is null or gateway.last_seen_at <= p_reported_at
        then p_status else gateway.status end,
      status_source = case when gateway.last_seen_at is null or gateway.last_seen_at <= p_reported_at
        then 'mqtt' else gateway.status_source end,
      last_seen_at = greatest(coalesce(gateway.last_seen_at, p_reported_at), p_reported_at)
  from public.greenhouses as greenhouse
  where greenhouse.code = p_greenhouse_code
    and gateway.greenhouse_id = greenhouse.id
    and gateway.code = p_gateway_code
    and gateway.device_type = 'gateway';

  if not found then
    raise exception using errcode = 'P0001', message = 'greenhouse gateway not found';
  end if;
end;
$function$;

revoke all on function public.ingest_gateway_status(text, text, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.ingest_gateway_status(text, text, timestamptz, text)
  to service_role;

create or replace function public.replace_demo_simulated_telemetry(
  p_greenhouse_id uuid,
  p_snapshot jsonb
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  greenhouse public.greenhouses%rowtype;
  snapshot_time timestamptz;
  reading jsonb;
  device_state jsonb;
  reading_device_id uuid;
  state_device_id uuid;
  reading_metric text;
  reading_unit text;
  reading_value numeric;
  reading_quality text;
  device_status text;
  device_last_seen_at timestamptz;
  submitted_device_ids uuid[] := array[]::uuid[];
  submitted_reading_keys text[] := array[]::text[];
  device_state_count integer;
  reading_count integer;
  distinct_metric_count integer;
begin
  if auth.uid() is null or not private.is_operator() then
    raise exception using errcode = '42501', message = 'operator access required';
  end if;
  if jsonb_typeof(p_snapshot) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_snapshot)) <> 4
    or not (p_snapshot ?& array['scenario', 'simulated_at', 'readings', 'device_states'])
    or jsonb_typeof(p_snapshot -> 'readings') is distinct from 'array'
    or jsonb_typeof(p_snapshot -> 'device_states') is distinct from 'array' then
    raise exception using errcode = '22023', message = 'simulated telemetry envelope is invalid';
  end if;
  if p_snapshot ->> 'scenario' not in ('normal', 'high_temperature', 'low_soil_moisture', 'device_offline') then
    raise exception using errcode = '22023', message = 'simulated scenario is invalid';
  end if;

  snapshot_time := (p_snapshot ->> 'simulated_at')::timestamptz;
  if snapshot_time is null or snapshot_time > now() + interval '5 minutes' then
    raise exception using errcode = '22023', message = 'simulated timestamp is invalid';
  end if;

  select * into greenhouse from public.greenhouses
  where id = p_greenhouse_id and is_demo
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'demo greenhouse not found';
  end if;

  select jsonb_array_length(p_snapshot -> 'readings'),
    jsonb_array_length(p_snapshot -> 'device_states')
  into reading_count, device_state_count;
  if reading_count < 4 or reading_count > 500
    or device_state_count <> (select count(*) from public.devices where greenhouse_id = p_greenhouse_id) then
    raise exception using errcode = '22023', message = 'simulated reading or device state count is invalid';
  end if;

  for device_state in select value from jsonb_array_elements(p_snapshot -> 'device_states') loop
    if jsonb_typeof(device_state) is distinct from 'object'
      or (select count(*) from jsonb_object_keys(device_state)) <> 3
      or not (device_state ?& array['device_id', 'status', 'last_seen_at']) then
      raise exception using errcode = '22023', message = 'simulated device state fields are invalid';
    end if;

    state_device_id := (device_state ->> 'device_id')::uuid;
    device_status := device_state ->> 'status';
    device_last_seen_at := (device_state ->> 'last_seen_at')::timestamptz;
    if state_device_id = any(submitted_device_ids)
      or not exists (select 1 from public.devices as device
        where device.id = state_device_id and device.greenhouse_id = p_greenhouse_id)
      or device_status not in ('online', 'offline')
      or device_last_seen_at is null or device_last_seen_at > snapshot_time then
      raise exception using errcode = '22023', message = 'simulated device state reference is invalid';
    end if;
    submitted_device_ids := array_append(submitted_device_ids, state_device_id);
  end loop;

  if exists (select 1 from public.devices as device
      where device.greenhouse_id = p_greenhouse_id and not (device.id = any(submitted_device_ids))) then
    raise exception using errcode = '22023', message = 'simulated device states must cover the greenhouse';
  end if;

  for reading in select value from jsonb_array_elements(p_snapshot -> 'readings') loop
    if jsonb_typeof(reading) is distinct from 'object'
      or (select count(*) from jsonb_object_keys(reading)) <> 7
      or not (reading ?& array['device_id', 'metric', 'value', 'unit', 'recorded_at', 'received_at', 'quality'])
      or jsonb_typeof(reading -> 'value') is distinct from 'number' then
      raise exception using errcode = '22023', message = 'simulated measurement fields are invalid';
    end if;

    reading_device_id := (reading ->> 'device_id')::uuid;
    reading_metric := reading ->> 'metric';
    reading_unit := reading ->> 'unit';
    reading_value := (reading ->> 'value')::numeric;
    reading_quality := reading ->> 'quality';
    if not exists (select 1 from public.devices as device
        where device.id = reading_device_id and device.greenhouse_id = p_greenhouse_id
          and device.device_type = 'sensor_node') then
      raise exception using errcode = '22023', message = 'simulated reading device is not registered in the demo greenhouse';
    end if;
    if not exists (select 1 from jsonb_array_elements(p_snapshot -> 'device_states') as item(value)
        where (value ->> 'device_id')::uuid = reading_device_id and value ->> 'status' = 'online') then
      raise exception using errcode = '22023', message = 'offline simulated devices cannot submit readings';
    end if;
    if not exists (select 1 from public.device_sensor_channels as channel
        where channel.device_id = reading_device_id and channel.metric = reading_metric
          and channel.unit = reading_unit)
      or (reading ->> 'recorded_at')::timestamptz <> snapshot_time
      or (reading ->> 'received_at')::timestamptz <> snapshot_time
      or reading_quality not in ('good', 'suspect', 'invalid') then
      raise exception using errcode = '22023', message = 'simulated measurement metric, unit, time, or quality is invalid';
    end if;

    if reading_device_id::text || ':' || reading_metric = any(submitted_reading_keys) then
      raise exception using errcode = '22023', message = 'duplicate device metric in simulated batch';
    end if;
    submitted_reading_keys := array_append(submitted_reading_keys, reading_device_id::text || ':' || reading_metric);
  end loop;

  select count(distinct item.value ->> 'metric')::integer into distinct_metric_count
  from jsonb_array_elements(p_snapshot -> 'readings') as item(value);
  if distinct_metric_count <> 4 then
    raise exception using errcode = '22023', message = 'simulated batch must include all four core metrics';
  end if;

  if exists (select 1
    from jsonb_array_elements(p_snapshot -> 'readings') as item(value)
    join public.sensor_readings as existing
      on existing.device_id = (item.value ->> 'device_id')::uuid
      and existing.metric = item.value ->> 'metric'
      and existing.recorded_at = (item.value ->> 'recorded_at')::timestamptz
    where existing.ingest_source <> 'simulated') then
    raise exception using errcode = '22023', message = 'simulated timestamp conflicts with a preserved reading';
  end if;

  delete from public.sensor_readings as existing
  using public.devices as device
  where existing.device_id = device.id
    and device.greenhouse_id = p_greenhouse_id
    and existing.ingest_source = 'simulated';

  for reading in select value from jsonb_array_elements(p_snapshot -> 'readings') loop
    insert into public.sensor_readings (
      device_id, metric, value, unit, recorded_at, received_at, quality, ingest_source
    ) values (
      (reading ->> 'device_id')::uuid, reading ->> 'metric', (reading ->> 'value')::numeric,
      reading ->> 'unit', (reading ->> 'recorded_at')::timestamptz,
      (reading ->> 'received_at')::timestamptz, reading ->> 'quality', 'simulated'
    );
  end loop;

  for device_state in select value from jsonb_array_elements(p_snapshot -> 'device_states') loop
    update public.devices as device
    set status = device_state ->> 'status',
        status_source = 'simulated',
        last_seen_at = (device_state ->> 'last_seen_at')::timestamptz
    where device.id = (device_state ->> 'device_id')::uuid
      and device.greenhouse_id = p_greenhouse_id;
  end loop;

  return reading_count;
end;
$function$;

revoke all on function public.replace_demo_simulated_telemetry(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.replace_demo_simulated_telemetry(uuid, jsonb)
  to authenticated;
