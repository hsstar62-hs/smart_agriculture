alter table public.sensor_readings
  add column if not exists ingest_source text not null default 'seed';

alter table public.sensor_readings
  drop constraint if exists sensor_readings_ingest_source_valid;

alter table public.sensor_readings
  add constraint sensor_readings_ingest_source_valid check (ingest_source in ('seed', 'mqtt'));

create or replace function public.ingest_telemetry (p_greenhouse_code text, p_device_code text, p_recorded_at timestamptz, p_measurements jsonb)
  returns integer
  language plpgsql
  security definer
  set search_path = pg_catalog
  as $function$
declare
  v_greenhouse_id uuid;
  sensor_node_id uuid;
  sensor_gateway_id uuid;
  measurement jsonb;
  metric_name text;
  measurement_unit text;
  measurement_quality text;
  measurement_value numeric;
  seen_metrics text[] := array[]::text[];
  measurement_count integer;
begin
  if p_greenhouse_code is null or pg_catalog.btrim(p_greenhouse_code) = '' or p_device_code is null or pg_catalog.btrim(p_device_code) = '' or p_recorded_at is null then
    raise exception
      using errcode = '22023', message = 'telemetry envelope is invalid';
  end if;
  if pg_catalog.jsonb_typeof(p_measurements) is distinct from 'array' or pg_catalog.jsonb_array_length(p_measurements)
    not between 1 and 4 then
    raise exception
      using errcode = '22023', message = 'measurement batch must contain one to four entries';
  end if;
  select
    greenhouse.id
  into
    v_greenhouse_id
  from
    public.greenhouses as greenhouse
  where
    greenhouse.code = p_greenhouse_code;
  select
    device.id,
    device.gateway_id
  into
    sensor_node_id,
    sensor_gateway_id
  from
    public.devices as device
  where
    device.code = p_device_code
    and device.greenhouse_id = v_greenhouse_id
    and device.device_type = 'sensor_node'
  for update;
  if v_greenhouse_id is null or sensor_node_id is null then
    raise exception
      using errcode = 'P0001', message = 'greenhouse or sensor node not found';
  end if;
  if sensor_gateway_id is null or not exists (
    select
      1
    from
      public.devices as gateway
    where
      gateway.id = sensor_gateway_id and gateway.greenhouse_id = v_greenhouse_id and gateway.device_type = 'gateway') then
    raise exception
      using errcode = 'P0001', message = 'sensor node gateway is not registered in the greenhouse';
  end if;
  for measurement in
  select
    item.value
  from
    pg_catalog.jsonb_array_elements(p_measurements) as item (value)
    loop
      if pg_catalog.jsonb_typeof(measurement) is distinct from 'object' or (
  select
    count(*)
  from
    pg_catalog.jsonb_object_keys(measurement)) <> 4 or not (measurement ?& array['metric', 'value', 'unit', 'quality']) then
        raise exception using errcode = '22023', message = 'measurement fields are invalid';
end if;
  if pg_catalog.jsonb_typeof(measurement -> 'metric') is distinct from 'string' or pg_catalog.jsonb_typeof(measurement -> 'unit') is distinct from 'string' or pg_catalog.jsonb_typeof(measurement -> 'quality') is distinct from 'string' or pg_catalog.jsonb_typeof(measurement -> 'value') is distinct from 'number' then
    raise exception
      using errcode = '22023', message = 'invalid measurement fields';
  end if;
  metric_name := measurement ->> 'metric';
  measurement_unit := measurement ->> 'unit';
  measurement_quality := measurement ->> 'quality';
  if not ((metric_name = 'air_temperature' and measurement_unit = '°C') or (metric_name in ('air_humidity', 'soil_moisture') and measurement_unit = '%') or (metric_name = 'light_intensity' and measurement_unit = 'lx')) then
    raise exception
      using errcode = '22023', message = 'invalid metric or unit';
  end if;
  if measurement_quality not in ('good', 'suspect', 'invalid') then
    raise exception
      using errcode = '22023', message = 'invalid quality';
  end if;
  begin
    measurement_value := (measurement ->> 'value')::numeric;
  exception
    when others then
      raise exception using errcode = '22023', message = 'measurement value is invalid';
  end;
  if measurement_value < - 9999999999.99 or measurement_value > 9999999999.99 then
    raise exception using errcode = '22023', message = 'measurement value is out of range';
    end if;
    if metric_name = any (seen_metrics) then
      raise exception using errcode = '22023', message = 'duplicate metric in measurement batch';
      end if;
      seen_metrics := pg_catalog.array_append(seen_metrics, metric_name);
end loop;
measurement_count := pg_catalog.jsonb_array_length(p_measurements);
for measurement in
select
  item.value
from
  pg_catalog.jsonb_array_elements(p_measurements) as item (value)
    loop
      insert into public.sensor_readings (device_id, metric, value, unit, recorded_at, received_at, quality, ingest_source)
        values (sensor_node_id, measurement ->> 'metric', (measurement ->> 'value')::numeric, measurement ->> 'unit', p_recorded_at, pg_catalog.now(), measurement ->> 'quality', 'mqtt')
      on conflict (device_id, metric, recorded_at)
        do update set
          value = excluded.value,
          unit = excluded.unit,
          received_at = excluded.received_at,
          quality = excluded.quality,
          ingest_source = 'mqtt';
      end loop;
      update
        public.devices
      set
        status = case when last_seen_at is null
          or last_seen_at < p_recorded_at then
          'online'
        else
          status
        end,
        last_seen_at = greatest (coalesce(last_seen_at, p_recorded_at), p_recorded_at)
      where
        id = sensor_node_id;
        return measurement_count;
end;

$function$;

create or replace function public.ingest_gateway_status (p_greenhouse_code text, p_gateway_code text, p_reported_at timestamptz, p_status text)
  returns void
  language plpgsql
  security definer
  set search_path = pg_catalog
  as $function$
begin
  if p_status is null or p_status not in ('online', 'offline', 'maintenance') then
    raise exception
      using errcode = '22023', message = 'invalid gateway status';
  end if;
  if p_greenhouse_code is null or pg_catalog.btrim(p_greenhouse_code) = '' or p_gateway_code is null or pg_catalog.btrim(p_gateway_code) = '' or p_reported_at is null then
    raise exception
      using errcode = '22023', message = 'gateway status envelope is invalid';
  end if;
  update
    public.devices as gateway
  set
    status = case when gateway.last_seen_at is null
      or gateway.last_seen_at <= p_reported_at then
      p_status
    else
      gateway.status
    end,
    last_seen_at = greatest (coalesce(gateway.last_seen_at, p_reported_at), p_reported_at)
  from
    public.greenhouses as greenhouse
  where
    greenhouse.code = p_greenhouse_code
    and gateway.greenhouse_id = greenhouse.id
    and gateway.code = p_gateway_code
    and gateway.device_type = 'gateway';
  if not found then
    raise exception
      using errcode = 'P0001', message = 'greenhouse gateway not found';
  end if;
end;
$function$;

revoke all on function public.ingest_telemetry (text, text, timestamptz, jsonb) from public, anon, authenticated;

revoke all on function public.ingest_gateway_status (text, text, timestamptz, text) from public, anon, authenticated;

grant execute on function public.ingest_telemetry (text, text, timestamptz, jsonb) to service_role;

grant execute on function public.ingest_gateway_status (text, text, timestamptz, text) to service_role;
