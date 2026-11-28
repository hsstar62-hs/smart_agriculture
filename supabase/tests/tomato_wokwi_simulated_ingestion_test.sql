begin;
select plan (27);

select ok (
  to_regprocedure('public.ingest_wokwi_simulated_telemetry(text,timestamptz,jsonb)') is not null,
  'a dedicated Wokwi simulated ingestion RPC exists'
);

select ok (
  exists (
    select 1
    from pg_constraint
    where conrelid = 'public.devices'::regclass
      and conname = 'devices_protocol_valid'
      and pg_get_constraintdef(oid) like '%wifi%'
  ),
  'device protocol accepts Wi-Fi'
);

select is (
  (
    select count(*)::integer
    from public.devices as device
    join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
    where greenhouse.code = 'YC-TOMATO-01' and device.code = 'SIM-ESP32-01'
      and device.device_type = 'sensor_node' and device.protocol = 'wifi'
      and device.gateway_id is null
  ),
  1,
  'the dedicated Wokwi node is separate from the ZigBee gateway'
);

select is (
  (
    select count(*)::integer
    from public.device_sensor_channels as channel
    join public.devices as device on device.id = channel.device_id
    where device.code = 'SIM-ESP32-01'
      and (channel.channel_code, channel.metric, channel.unit, channel.height_reference) in (
        ('AIR-T', 'air_temperature', '°C', 'canopy_air'),
        ('AIR-H', 'air_humidity', '%', 'canopy_air'),
        ('SOIL-M', 'soil_moisture', '%', 'root_depth'),
        ('LIGHT', 'light_intensity', 'lx', 'canopy_top')
      )
  ),
  4,
  'the simulator has the four correct metric channels and units'
);

select is (
  (
    select count(*)::integer
    from public.device_placements as placement
    join public.devices as device on device.id = placement.device_id
    where device.code = 'SIM-ESP32-01'
      and placement.placement_status = 'unplaced'
      and placement.zone_id is null
      and placement.x_m is null and placement.y_m is null and placement.z_m is null
  ),
  1,
  'the simulated node is not shown as a physical greenhouse point'
);

select ok (
  to_regprocedure('public.ingest_wokwi_simulated_telemetry(text,timestamptz,jsonb)') is not null
    and has_function_privilege(
      'service_role',
      to_regprocedure('public.ingest_wokwi_simulated_telemetry(text,timestamptz,jsonb)'),
      'EXECUTE'
    )
    and not has_function_privilege(
      'anon',
      to_regprocedure('public.ingest_wokwi_simulated_telemetry(text,timestamptz,jsonb)'),
      'EXECUTE'
    )
    and not has_function_privilege(
      'authenticated',
      to_regprocedure('public.ingest_wokwi_simulated_telemetry(text,timestamptz,jsonb)'),
      'EXECUTE'
    ),
  'only the service role can execute the Wokwi ingestion RPC'
);

create temporary table wokwi_other_device_state as
select device.id, device.status, device.status_source, device.last_seen_at
from public.devices as device
join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
where greenhouse.code = 'YC-TOMATO-01' and device.code <> 'SIM-ESP32-01';

set local role service_role;

select lives_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-01-' || extract(epoch from date_trunc('second', now()))::bigint || '-1',
    date_trunc('second', now()),
    '[
      {"metric":"air_temperature","value":23.5,"unit":"°C","quality":"good"},
      {"metric":"air_humidity","value":65.0,"unit":"%","quality":"good"},
      {"metric":"soil_moisture","value":41.0,"unit":"%","quality":"good"},
      {"metric":"light_intensity","value":1200.0,"unit":"lx","quality":"good"}
    ]'::jsonb
  )$$,
  'a valid four-metric simulator message is accepted'
);

select lives_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-01-' || extract(epoch from date_trunc('second', now()))::bigint || '-1',
    date_trunc('second', now()),
    '[
      {"metric":"air_temperature","value":23.5,"unit":"°C","quality":"good"},
      {"metric":"air_humidity","value":65.0,"unit":"%","quality":"good"},
      {"metric":"soil_moisture","value":41.0,"unit":"%","quality":"good"},
      {"metric":"light_intensity","value":1200.0,"unit":"lx","quality":"good"}
    ]'::jsonb
  )$$,
  'an identical message retry is idempotently accepted'
);

select is (
  (
    select count(*)::integer
    from public.sensor_readings as reading
    join public.devices as device on device.id = reading.device_id
    where device.code = 'SIM-ESP32-01'
      and reading.recorded_at = date_trunc('second', now())
      and reading.ingest_source = 'simulated'
  ),
  4,
  'the message produces only four simulated readings'
);

select is (
  (
    select device.status || ':' || device.status_source
    from public.devices as device
    where device.code = 'SIM-ESP32-01'
  ),
  'online:simulated',
  'only a received Wokwi message marks the simulator online and simulated'
);

select throws_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-02-' || extract(epoch from date_trunc('second', now()))::bigint || '-2',
    date_trunc('second', now()),
    '[{"metric":"air_temperature","value":23.5,"unit":"°C","quality":"good"},{"metric":"air_humidity","value":65,"unit":"%","quality":"good"},{"metric":"soil_moisture","value":41,"unit":"%","quality":"good"},{"metric":"light_intensity","value":1200,"unit":"lx","quality":"good"}]'::jsonb
  )$$,
  '22023', 'invalid Wokwi message id', 'a message ID for another device is rejected'
);

select throws_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-01-' || (extract(epoch from date_trunc('second', now()))::bigint - 1) || '-8',
    date_trunc('second', now()),
    '[{"metric":"air_temperature","value":23.5,"unit":"°C","quality":"good"},{"metric":"air_humidity","value":65,"unit":"%","quality":"good"},{"metric":"soil_moisture","value":41,"unit":"%","quality":"good"},{"metric":"light_intensity","value":1200,"unit":"lx","quality":"good"}]'::jsonb
  )$$,
  '22023', 'invalid Wokwi message id', 'a message ID with a mismatched timestamp is rejected'
);

select throws_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-01-' || extract(epoch from date_trunc('second', now()))::bigint || '-3',
    date_trunc('second', now()),
    '[{"metric":"air_temperature","value":23.5,"unit":"°C","quality":"good"},{"metric":"air_humidity","value":65,"unit":"%","quality":"good"},{"metric":"soil_moisture","value":41,"unit":"%","quality":"good"}]'::jsonb
  )$$,
  '22023', 'simulated telemetry envelope is invalid', 'a batch missing a core metric is rejected'
);

select throws_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-01-' || extract(epoch from date_trunc('second', now()))::bigint || '-4',
    date_trunc('second', now()),
    '[{"metric":"air_temperature","value":23.5,"unit":"%","quality":"good"},{"metric":"air_humidity","value":65,"unit":"%","quality":"good"},{"metric":"soil_moisture","value":41,"unit":"%","quality":"good"},{"metric":"light_intensity","value":1200,"unit":"lx","quality":"good"}]'::jsonb
  )$$,
  '22023', 'simulated measurement metric, unit, or quality is invalid', 'a metric with the wrong unit is rejected'
);

select throws_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-01-' || extract(epoch from date_trunc('second', now()))::bigint || '-12',
    date_trunc('second', now()),
    '[{"metric":"air_temperature","value":81,"unit":"°C","quality":"good"},{"metric":"air_humidity","value":65,"unit":"%","quality":"good"},{"metric":"soil_moisture","value":41,"unit":"%","quality":"good"},{"metric":"light_intensity","value":1200,"unit":"lx","quality":"good"}]'::jsonb
  )$$,
  '22023', 'simulated measurement value is outside the sensor range', 'an air temperature outside the sensor range is rejected'
);

select throws_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-01-' || extract(epoch from date_trunc('second', now()))::bigint || '-13',
    date_trunc('second', now()),
    '[{"metric":"air_temperature","value":23.5,"unit":"°C","quality":"good"},{"metric":"air_humidity","value":101,"unit":"%","quality":"good"},{"metric":"soil_moisture","value":41,"unit":"%","quality":"good"},{"metric":"light_intensity","value":1200,"unit":"lx","quality":"good"}]'::jsonb
  )$$,
  '22023', 'simulated measurement value is outside the sensor range', 'humidity above 100 percent is rejected'
);

select throws_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-01-' || extract(epoch from date_trunc('second', now()))::bigint || '-14',
    date_trunc('second', now()),
    '[{"metric":"air_temperature","value":23.5,"unit":"°C","quality":"good"},{"metric":"air_humidity","value":65,"unit":"%","quality":"good"},{"metric":"soil_moisture","value":-1,"unit":"%","quality":"good"},{"metric":"light_intensity","value":1200,"unit":"lx","quality":"good"}]'::jsonb
  )$$,
  '22023', 'simulated measurement value is outside the sensor range', 'negative soil moisture is rejected'
);

select throws_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-01-' || extract(epoch from date_trunc('second', now()))::bigint || '-15',
    date_trunc('second', now()),
    '[{"metric":"air_temperature","value":23.5,"unit":"°C","quality":"good"},{"metric":"air_humidity","value":65,"unit":"%","quality":"good"},{"metric":"soil_moisture","value":41,"unit":"%","quality":"good"},{"metric":"light_intensity","value":50001,"unit":"lx","quality":"good"}]'::jsonb
  )$$,
  '22023', 'simulated measurement value is outside the sensor range', 'light above the simulator ADC range is rejected'
);

select throws_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-01-' || extract(epoch from date_trunc('second', now()))::bigint || '-9',
    date_trunc('second', now()),
    '[{"metric":"air_temperature","value":23.5,"unit":"°C","quality":"good"},{"metric":"air_temperature","value":23.6,"unit":"°C","quality":"good"},{"metric":"air_humidity","value":65,"unit":"%","quality":"good"},{"metric":"soil_moisture","value":41,"unit":"%","quality":"good"}]'::jsonb
  )$$,
  '22023', 'simulated telemetry envelope is invalid', 'a duplicate metric is rejected'
);

select throws_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-01-' || extract(epoch from date_trunc('second', now()))::bigint || '-10',
    date_trunc('second', now()),
    '[{"metric":"air_temperature","value":23.5,"unit":"°C","quality":"good"},{"metric":"air_humidity","value":65,"unit":"%","quality":"good"},{"metric":"soil_moisture","value":41,"unit":"%","quality":"good"},{"metric":"light_intensity","value":1200,"unit":"lx","quality":"good"},{"metric":"unknown","value":1,"unit":"x","quality":"good"}]'::jsonb
  )$$,
  '22023', 'simulated telemetry envelope is invalid', 'an extra metric is rejected'
);

select throws_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-01-' || extract(epoch from date_trunc('second', now() - interval '6 minutes'))::bigint || '-5',
    date_trunc('second', now() - interval '6 minutes'),
    '[{"metric":"air_temperature","value":23.5,"unit":"°C","quality":"good"},{"metric":"air_humidity","value":65,"unit":"%","quality":"good"},{"metric":"soil_moisture","value":41,"unit":"%","quality":"good"},{"metric":"light_intensity","value":1200,"unit":"lx","quality":"good"}]'::jsonb
  )$$,
  '22023', 'simulated telemetry timestamp is outside the acceptance window', 'a stale simulator message is rejected'
);

select throws_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-01-' || extract(epoch from date_trunc('second', now() + interval '6 minutes'))::bigint || '-11',
    date_trunc('second', now() + interval '6 minutes'),
    '[{"metric":"air_temperature","value":23.5,"unit":"°C","quality":"good"},{"metric":"air_humidity","value":65,"unit":"%","quality":"good"},{"metric":"soil_moisture","value":41,"unit":"%","quality":"good"},{"metric":"light_intensity","value":1200,"unit":"lx","quality":"good"}]'::jsonb
  )$$,
  '22023', 'simulated telemetry timestamp is outside the acceptance window', 'a future simulator message outside the window is rejected'
);

select throws_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-01-' || extract(epoch from date_trunc('second', now() + interval '1 second'))::bigint || '-6',
    date_trunc('second', now() + interval '1 second'),
    '[{"metric":"air_temperature","value":23.5,"unit":"°C","quality":"good"},{"metric":"air_humidity","value":65,"unit":"%","quality":"good"},{"metric":"soil_moisture","value":41,"unit":"%","quality":"good"},{"metric":"light_intensity","value":1200,"unit":"lx","quality":"good"}]'::jsonb
  )$$,
  '22023', 'simulated telemetry write rate exceeded', 'a new message within five seconds is rate limited'
);

reset role;

insert into public.sensor_readings (
  device_id, metric, value, unit, recorded_at, received_at, quality, ingest_source
)
select device.id, 'air_temperature', 12.34, '°C', date_trunc('second', now()) + interval '30 seconds', now(), 'good', 'seed'
from public.devices as device
where device.code = 'SIM-ESP32-01';

set local role service_role;

select throws_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-01-' || extract(epoch from date_trunc('second', now() + interval '30 seconds'))::bigint || '-7',
    date_trunc('second', now() + interval '30 seconds'),
    '[{"metric":"air_temperature","value":23.5,"unit":"°C","quality":"good"},{"metric":"air_humidity","value":65,"unit":"%","quality":"good"},{"metric":"soil_moisture","value":41,"unit":"%","quality":"good"},{"metric":"light_intensity","value":1200,"unit":"lx","quality":"good"}]'::jsonb
  )$$,
  '22023', 'simulated telemetry timestamp conflicts with a preserved reading', 'a seed reading cannot be overwritten by a simulator message'
);

reset role;

select is (
  (
    select count(*)::integer
    from public.sensor_readings as reading
    join public.devices as device on device.id = reading.device_id
    where device.code = 'SIM-ESP32-01'
      and reading.metric = 'air_temperature'
      and reading.recorded_at = date_trunc('second', now()) + interval '30 seconds'
      and reading.value = 12.34
      and reading.ingest_source = 'seed'
  ),
  1,
  'the preserved seed row remains unchanged after a conflicting message'
);

insert into public.sensor_readings (
  device_id, metric, value, unit, recorded_at, received_at, quality, ingest_source
)
select device.id, 'air_temperature', 12.35, '°C', date_trunc('second', now()) + interval '31 seconds', now(), 'good', 'mqtt'
from public.devices as device
where device.code = 'SIM-ESP32-01';

set local role service_role;

select throws_ok (
  $$select public.ingest_wokwi_simulated_telemetry(
    'SIM-ESP32-01-' || extract(epoch from date_trunc('second', now() + interval '31 seconds'))::bigint || '-16',
    date_trunc('second', now() + interval '31 seconds'),
    '[{"metric":"air_temperature","value":23.5,"unit":"°C","quality":"good"},{"metric":"air_humidity","value":65,"unit":"%","quality":"good"},{"metric":"soil_moisture","value":41,"unit":"%","quality":"good"},{"metric":"light_intensity","value":1200,"unit":"lx","quality":"good"}]'::jsonb
  )$$,
  '22023', 'simulated telemetry timestamp conflicts with a preserved reading', 'an MQTT reading cannot be overwritten by a simulator message'
);

reset role;

select ok (
  not exists (
    select 1
    from wokwi_other_device_state as previous
    join public.devices as current on current.id = previous.id
    where current.status is distinct from previous.status
      or current.status_source is distinct from previous.status_source
      or current.last_seen_at is distinct from previous.last_seen_at
  ),
  'STM32 nodes, the gateway, and other simulator inventory remain unchanged'
);

select * from finish ();
rollback;
