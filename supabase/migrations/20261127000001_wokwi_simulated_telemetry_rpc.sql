create or replace function public.ingest_wokwi_simulated_telemetry(
  p_message_id text,
  p_recorded_at timestamptz,
  p_measurements jsonb
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_greenhouse_id uuid;
  simulator_id uuid;
  measurement jsonb;
  metric_name text;
  metric_unit text;
  observed_metrics text[] := array[]::text[];
  existing_simulated_count integer;
  last_received_at timestamptz;
  received_time timestamptz := clock_timestamp();
begin
  if p_message_id is null
    or p_message_id !~ '^SIM-ESP32-01-[0-9]{10,12}-[1-9][0-9]*$'
    or p_recorded_at is null then
    raise exception using errcode = '22023', message = 'invalid Wokwi message id';
  end if;

  if split_part(p_message_id, '-', 4)::numeric <> floor(extract(epoch from p_recorded_at))::numeric
    or date_trunc('second', p_recorded_at) <> p_recorded_at then
    raise exception using errcode = '22023', message = 'invalid Wokwi message id';
  end if;

  if p_recorded_at < received_time - interval '5 minutes'
    or p_recorded_at > received_time + interval '5 minutes' then
    raise exception using errcode = '22023', message = 'simulated telemetry timestamp is outside the acceptance window';
  end if;

  if jsonb_typeof(p_measurements) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'simulated telemetry envelope is invalid';
  end if;
  if jsonb_array_length(p_measurements) <> 4 then
    raise exception using errcode = '22023', message = 'simulated telemetry envelope is invalid';
  end if;

  select greenhouse.id, device.id
  into v_greenhouse_id, simulator_id
  from public.greenhouses as greenhouse
  join public.devices as device on device.greenhouse_id = greenhouse.id
  where greenhouse.code = 'YC-TOMATO-01'
    and greenhouse.is_demo
    and device.code = 'SIM-ESP32-01'
    and device.device_type = 'sensor_node'
    and device.protocol = 'wifi'
    and device.gateway_id is null
    and device.hardware_model like 'Wokwi ESP32%'
  for update of device;

  if not found then
    raise exception using errcode = 'P0001', message = 'Wokwi simulator is not registered';
  end if;

  for measurement in select value from jsonb_array_elements(p_measurements)
  loop
    if jsonb_typeof(measurement) is distinct from 'object' then
      raise exception using errcode = '22023', message = 'simulated telemetry envelope is invalid';
    end if;
    if (select count(*) from jsonb_object_keys(measurement)) <> 4
      or not (measurement ?& array['metric', 'value', 'unit', 'quality'])
      or jsonb_typeof(measurement -> 'value') is distinct from 'number' then
      raise exception using errcode = '22023', message = 'simulated telemetry envelope is invalid';
    end if;

    metric_name := measurement ->> 'metric';
    metric_unit := measurement ->> 'unit';
    if metric_name is null or metric_name = any(observed_metrics) then
      raise exception using errcode = '22023', message = 'simulated telemetry envelope is invalid';
    end if;
    observed_metrics := array_append(observed_metrics, metric_name);

    if not exists (
      select 1
      from (values
        ('air_temperature'::text, '°C'::text),
        ('air_humidity'::text, '%'::text),
        ('soil_moisture'::text, '%'::text),
        ('light_intensity'::text, 'lx'::text)
      ) as expected(metric, unit)
      where expected.metric = metric_name and expected.unit = metric_unit
    ) or measurement ->> 'quality' is distinct from 'good' then
      raise exception using errcode = '22023', message = 'simulated measurement metric, unit, or quality is invalid';
    end if;

    if (metric_name = 'air_temperature'
        and ((measurement ->> 'value')::numeric < -40 or (measurement ->> 'value')::numeric > 80))
      or (metric_name in ('air_humidity', 'soil_moisture')
        and ((measurement ->> 'value')::numeric < 0 or (measurement ->> 'value')::numeric > 100))
      or (metric_name = 'light_intensity'
        and ((measurement ->> 'value')::numeric < 0 or (measurement ->> 'value')::numeric > 50000)) then
      raise exception using errcode = '22023', message = 'simulated measurement value is outside the sensor range';
    end if;

    if not exists (
      select 1
      from public.device_sensor_channels as channel
      where channel.device_id = simulator_id
        and channel.metric = metric_name
        and channel.unit = metric_unit
    ) then
      raise exception using errcode = '22023', message = 'simulated measurement channel is not registered';
    end if;
  end loop;

  if not ('air_temperature' = any(observed_metrics)
    and 'air_humidity' = any(observed_metrics)
    and 'soil_moisture' = any(observed_metrics)
    and 'light_intensity' = any(observed_metrics)) then
    raise exception using errcode = '22023', message = 'simulated telemetry envelope is invalid';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_measurements) as item(value)
    join public.sensor_readings as existing
      on existing.device_id = simulator_id
      and existing.metric = item.value ->> 'metric'
      and existing.recorded_at = p_recorded_at
    where existing.ingest_source <> 'simulated'
  ) then
    raise exception using errcode = '22023', message = 'simulated telemetry timestamp conflicts with a preserved reading';
  end if;

  select count(*)::integer
  into existing_simulated_count
  from public.sensor_readings as existing
  where existing.device_id = simulator_id
    and existing.recorded_at = p_recorded_at
    and existing.ingest_source = 'simulated';

  if existing_simulated_count > 0 then
    if existing_simulated_count <> 4 or exists (
      select 1
      from jsonb_array_elements(p_measurements) as item(value)
      left join public.sensor_readings as existing
        on existing.device_id = simulator_id
        and existing.metric = item.value ->> 'metric'
        and existing.recorded_at = p_recorded_at
        and existing.ingest_source = 'simulated'
      where existing.id is null
        or existing.value is distinct from (item.value ->> 'value')::numeric
        or existing.unit is distinct from (item.value ->> 'unit')
        or existing.quality is distinct from (item.value ->> 'quality')
    ) then
      raise exception using errcode = '22023', message = 'simulated telemetry timestamp conflicts with an existing simulation';
    end if;

    return 4;
  end if;

  select max(existing.received_at)
  into last_received_at
  from public.sensor_readings as existing
  where existing.device_id = simulator_id
    and existing.ingest_source = 'simulated';

  if last_received_at is not null
    and last_received_at > received_time - interval '5 seconds' then
    raise exception using errcode = '22023', message = 'simulated telemetry write rate exceeded';
  end if;

  insert into public.sensor_readings (
    device_id, metric, value, unit, recorded_at, received_at, quality, ingest_source
  )
  select simulator_id, item.value ->> 'metric', (item.value ->> 'value')::numeric,
    item.value ->> 'unit', p_recorded_at, received_time, item.value ->> 'quality', 'simulated'
  from jsonb_array_elements(p_measurements) as item(value);

  update public.devices as device
  set status = 'online',
      status_source = 'simulated',
      last_seen_at = greatest(coalesce(device.last_seen_at, p_recorded_at), p_recorded_at)
  where device.id = simulator_id and device.greenhouse_id = v_greenhouse_id;

  return 4;
end;
$function$;

revoke all on function public.ingest_wokwi_simulated_telemetry(text, timestamptz, jsonb)
  from public, anon, authenticated;
grant execute on function public.ingest_wokwi_simulated_telemetry(text, timestamptz, jsonb)
  to service_role;
