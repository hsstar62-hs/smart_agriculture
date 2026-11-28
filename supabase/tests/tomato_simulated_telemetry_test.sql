begin;
select plan (15);

select has_column ('public', 'devices', 'status_source', 'device presence records its source');
select ok (
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.sensor_readings'::regclass
      and conname = 'sensor_readings_ingest_source_valid'
      and pg_get_constraintdef(oid) like '%simulated%'
  ), 'sensor readings accept a simulated source');
select ok (
  to_regprocedure('public.replace_demo_simulated_telemetry(uuid,jsonb)') is not null,
  'operator-only simulated telemetry replacement RPC exists');

insert into public.greenhouses (code, name, province, city, crop, area_m2, responsible_person, is_demo)
values
  ('SIM-TELEMETRY-A', '模拟数据测试温室 A', '山西省', '运城市', '番茄', 656, '测试值守员', true),
  ('SIM-TELEMETRY-B', '模拟数据测试温室 B', '山西省', '运城市', '番茄', 656, '测试值守员', true);

insert into public.devices (greenhouse_id, code, name, device_type, protocol, hardware_model, status)
select greenhouse.id, greenhouse.code || '-NODE', '测试传感节点', 'sensor_node', 'zigbee', 'STM32 test node', 'maintenance'
from public.greenhouses as greenhouse
where greenhouse.code in ('SIM-TELEMETRY-A', 'SIM-TELEMETRY-B');

insert into public.device_sensor_channels (device_id, channel_code, metric, unit, height_reference)
select device.id, channel.channel_code, channel.metric, channel.unit, channel.height_reference
from public.devices as device
join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
cross join (values
  ('AIR-T', 'air_temperature', '°C', 'canopy_air'),
  ('AIR-H', 'air_humidity', '%', 'canopy_air'),
  ('SOIL-M', 'soil_moisture', '%', 'root_depth'),
  ('LIGHT', 'light_intensity', 'lx', 'canopy_top')
) as channel(channel_code, metric, unit, height_reference)
where greenhouse.code in ('SIM-TELEMETRY-A', 'SIM-TELEMETRY-B');

insert into public.sensor_readings (device_id, metric, value, unit, recorded_at, received_at, quality, ingest_source)
select device.id, 'air_temperature', 21, '°C', '2026-11-18T00:00:00Z'::timestamptz, '2026-11-18T00:01:00Z'::timestamptz, 'good', 'seed'
from public.devices as device where device.code = 'SIM-TELEMETRY-A-NODE'
union all
select device.id, 'air_temperature', 22, '°C', '2026-11-18T01:00:00Z'::timestamptz, '2026-11-18T01:01:00Z'::timestamptz, 'good', 'mqtt'
from public.devices as device where device.code = 'SIM-TELEMETRY-A-NODE';

create temporary table simulated_telemetry_fixture as
select greenhouse.code,
  device.id as device_id,
  sampled.sampled_at,
  jsonb_build_object(
    'scenario', 'normal',
    'simulated_at', sampled.sampled_at,
    'readings', jsonb_build_array(
      jsonb_build_object('device_id', device.id, 'metric', 'air_temperature', 'value', 24.5, 'unit', '°C', 'recorded_at', sampled.sampled_at, 'received_at', sampled.sampled_at, 'quality', 'good'),
      jsonb_build_object('device_id', device.id, 'metric', 'air_humidity', 'value', 66, 'unit', '%', 'recorded_at', sampled.sampled_at, 'received_at', sampled.sampled_at, 'quality', 'good'),
      jsonb_build_object('device_id', device.id, 'metric', 'soil_moisture', 'value', 40, 'unit', '%', 'recorded_at', sampled.sampled_at, 'received_at', sampled.sampled_at, 'quality', 'good'),
      jsonb_build_object('device_id', device.id, 'metric', 'light_intensity', 'value', 12000, 'unit', 'lx', 'recorded_at', sampled.sampled_at, 'received_at', sampled.sampled_at, 'quality', 'good')
    ),
    'device_states', jsonb_build_array(
      jsonb_build_object('device_id', device.id, 'status', 'online', 'last_seen_at', sampled.sampled_at)
    )
  ) as snapshot
from public.greenhouses as greenhouse
join public.devices as device on device.greenhouse_id = greenhouse.id
cross join lateral (select now() - interval '2 minutes' as sampled_at) as sampled
where greenhouse.code in ('SIM-TELEMETRY-A', 'SIM-TELEMETRY-B');
grant select on simulated_telemetry_fixture to authenticated;

insert into private.operator_allowlist (user_id)
values ('11111111-1111-4111-8111-111111111111')
on conflict (user_id) do nothing;

select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
set local role authenticated;
select throws_ok ($$
  select public.replace_demo_simulated_telemetry(
    (select id from public.greenhouses where code = 'SIM-TELEMETRY-A'),
    (select snapshot from simulated_telemetry_fixture where code = 'SIM-TELEMETRY-A')
  )
$$, '42501', 'operator access required', 'authenticated non-operators cannot upload simulated telemetry');
reset role;

select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select lives_ok ($$
  select public.replace_demo_simulated_telemetry(
    (select id from public.greenhouses where code = 'SIM-TELEMETRY-B'),
    (select snapshot from simulated_telemetry_fixture where code = 'SIM-TELEMETRY-B')
  )
$$, 'the operator can upload all four current environmental metrics');
select lives_ok ($$
  select public.replace_demo_simulated_telemetry(
    (select id from public.greenhouses where code = 'SIM-TELEMETRY-A'),
    (select snapshot from simulated_telemetry_fixture where code = 'SIM-TELEMETRY-A')
  )
$$, 'a demo greenhouse can receive an isolated simulated batch');
select lives_ok ($$
  select public.replace_demo_simulated_telemetry(
    (select id from public.greenhouses where code = 'SIM-TELEMETRY-A'),
    (select jsonb_set(snapshot, '{readings,0,value}', '25.5'::jsonb)
      from simulated_telemetry_fixture where code = 'SIM-TELEMETRY-A')
  )
$$, 'the next upload atomically replaces the prior simulated batch');
reset role;

select is ((
  select count(*)::integer
  from public.sensor_readings as reading
  join public.devices as device on device.id = reading.device_id
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'SIM-TELEMETRY-A' and reading.ingest_source = 'simulated'
), 4, 'replacement leaves only the latest simulated batch in its greenhouse');
select is ((
  select count(*)::integer
  from public.sensor_readings as reading
  join public.devices as device on device.id = reading.device_id
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'SIM-TELEMETRY-A' and reading.metric = 'air_temperature'
    and reading.value = 25.5 and reading.ingest_source = 'simulated'
), 1, 'the replacement stores the latest simulated value');
select is ((
  select count(*)::integer
  from public.sensor_readings as reading
  join public.devices as device on device.id = reading.device_id
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'SIM-TELEMETRY-A' and reading.ingest_source in ('seed', 'mqtt')
), 2, 'seed and MQTT readings are preserved');
select is ((
  select count(*)::integer
  from public.sensor_readings as reading
  join public.devices as device on device.id = reading.device_id
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'SIM-TELEMETRY-B' and reading.ingest_source = 'simulated'
), 4, 'uploading another greenhouse does not remove its simulated batch');
select is ((
  select coalesce(to_jsonb(device)->>'status_source', '') || '|' || device.status
  from public.devices as device where device.code = 'SIM-TELEMETRY-A-NODE'
), 'simulated|online', 'device presence records the simulated source and latest report time');
select is ((
  select count(distinct metric)::integer
  from public.sensor_readings as reading
  join public.devices as device on device.id = reading.device_id
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'SIM-TELEMETRY-A' and reading.ingest_source = 'simulated'
), 4, 'latest batch includes temperature, humidity, soil moisture, and light');

select throws_ok ($$
  select public.replace_demo_simulated_telemetry(
    (select id from public.greenhouses where code = 'SIM-TELEMETRY-A'),
    (select jsonb_set(snapshot, '{readings,0,device_id}', to_jsonb((select id from public.devices where code = 'SIM-TELEMETRY-B-NODE')))
      from simulated_telemetry_fixture where code = 'SIM-TELEMETRY-A')
  )
$$, '22023', 'simulated reading device is not registered in the demo greenhouse', 'a reading from another greenhouse is rejected');
select is ((
  select count(*)::integer
  from public.sensor_readings as reading
  join public.devices as device on device.id = reading.device_id
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'SIM-TELEMETRY-A' and reading.ingest_source = 'simulated'
), 4, 'a rejected upload preserves the previous simulated batch');

select * from finish ();
rollback;
