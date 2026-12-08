begin;
select plan (10);

select ok (
  exists (select 1 from pg_extension where extname = 'pg_cron'),
  'local Supabase has pg_cron enabled'
);
select ok (
  to_regprocedure('cron.schedule(text,text,text)') is not null,
  'named cron scheduling API is available'
);
select ok (
  exists (select 1 from cron.job where jobname = 'tomato-simulated-telemetry-cleanup'),
  'the local simulated telemetry cleanup job is installed'
);
select is (
  (select schedule from cron.job where jobname = 'tomato-simulated-telemetry-cleanup'),
  '17 3 * * *',
  'the cleanup job runs daily at 03:17 UTC'
);
select ok (
  (select command like '%ingest_source = ''simulated''%'
      and command like '%greenhouse.is_demo is true%'
      and command like '%interval ''10 days''%'
      and command not like '%ingest_source = ''seed''%'
      and command not like '%ingest_source = ''mqtt''%'
    from cron.job where jobname = 'tomato-simulated-telemetry-cleanup'),
  'the scheduled command is limited to demo simulated readings older than 10 days'
);

insert into public.greenhouses (code, name, province, city, crop, area_m2, responsible_person, is_demo)
values
  ('SIM-CLEANUP-DEMO', '模拟清理测试温室', '山西省', '运城市', '番茄', 656, '测试值守员', true),
  ('SIM-CLEANUP-PROTECTED', '非演示保护测试温室', '山西省', '运城市', '番茄', 656, '测试值守员', false);

insert into public.devices (greenhouse_id, code, name, device_type, protocol, hardware_model)
select greenhouse.id, greenhouse.code || '-NODE', '清理边界测试节点', 'sensor_node', 'zigbee', 'STM32 test node'
from public.greenhouses as greenhouse
where greenhouse.code in ('SIM-CLEANUP-DEMO', 'SIM-CLEANUP-PROTECTED');

insert into public.sensor_readings (device_id, metric, value, unit, recorded_at, received_at, quality, ingest_source)
select device.id, sample.metric, sample.value, sample.unit, sample.recorded_at, now(), 'good', sample.ingest_source
from public.devices as device
join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
cross join lateral (
  values
    ('air_temperature', 24.0::numeric, '°C', now() - interval '11 days', 'simulated'),
    ('air_humidity', 64.0::numeric, '%', now() - interval '11 days', 'seed'),
    ('soil_moisture', 42.0::numeric, '%', now() - interval '11 days', 'mqtt'),
    ('light_intensity', 12000.0::numeric, 'lx', now() - interval '9 days', 'simulated')
) as sample(metric, value, unit, recorded_at, ingest_source)
where greenhouse.code = 'SIM-CLEANUP-DEMO'
union all
select device.id, 'air_temperature', 24.0, '°C', now() - interval '11 days', now(), 'good', 'simulated'
from public.devices as device
join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
where greenhouse.code = 'SIM-CLEANUP-PROTECTED';

select lives_ok (
  (select command from cron.job where jobname = 'tomato-simulated-telemetry-cleanup'),
  'the exact scheduled cleanup command runs successfully'
);
select is (
  (select count(*)::integer from public.sensor_readings as reading
    join public.devices as device on device.id = reading.device_id
    join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
    where greenhouse.code = 'SIM-CLEANUP-DEMO' and reading.ingest_source = 'simulated'
      and reading.recorded_at < now() - interval '10 days'),
  0,
  'simulated readings older than 10 days are removed from the demo greenhouse'
);
select is (
  (select count(*)::integer from public.sensor_readings as reading
    join public.devices as device on device.id = reading.device_id
    join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
    where greenhouse.code = 'SIM-CLEANUP-DEMO' and reading.ingest_source = 'simulated'),
  1,
  'recent simulated readings remain available'
);
select is (
  (select count(*)::integer from public.sensor_readings as reading
    join public.devices as device on device.id = reading.device_id
    join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
    where greenhouse.code = 'SIM-CLEANUP-DEMO' and reading.ingest_source in ('seed', 'mqtt')),
  2,
  'seed and MQTT readings are preserved'
);
select is (
  (select count(*)::integer from public.sensor_readings as reading
    join public.devices as device on device.id = reading.device_id
    join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
    where greenhouse.code = 'SIM-CLEANUP-PROTECTED' and reading.ingest_source = 'simulated'),
  1,
  'simulated readings outside demo greenhouses are preserved'
);

select * from finish ();
rollback;
