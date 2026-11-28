begin;
select
  plan (39);
insert into public.greenhouses (id, code, name, province, city, crop, responsible_person, is_demo)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-000000000001', 'TEST-MQTT-GH', 'MQTT Test Greenhouse', 'Test', 'Test', 'Tomato', 'Test', false),
  ('aaaaaaaa-aaaa-4aaa-8aaa-000000000002', 'TEST-MQTT-OTHER', 'MQTT Other Greenhouse', 'Test', 'Test', 'Tomato', 'Test', false);
insert into public.devices (id, greenhouse_id, code, name, device_type, protocol, hardware_model, gateway_id, status)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001', 'TEST-MQTT-GW', 'Test Gateway', 'gateway', 'ethernet', 'Test Gateway', null, 'offline'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001', 'TEST-MQTT-NODE', 'Test Node', 'sensor_node', 'zigbee', 'STM32 Test Node', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001', 'offline'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-000000000003', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001', 'TEST-MQTT-UNGATEWAYED', 'Ungatewayed Node', 'sensor_node', 'zigbee', 'STM32 Test Node', null, 'offline'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-000000000004', 'aaaaaaaa-aaaa-4aaa-8aaa-000000000002', 'TEST-MQTT-OTHER-NODE', 'Other Greenhouse Node', 'sensor_node', 'zigbee', 'STM32 Test Node', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001', 'offline');
select
  has_column ('public', 'sensor_readings', 'ingest_source', 'sensor readings record their ingestion source');
select
  ok ((
      select
        count(*) = 100
        and count(*) filter (where to_jsonb (reading) ->> 'ingest_source' = 'seed') = 100
      from
        public.sensor_readings as reading
      where
        to_jsonb (reading) ->> 'ingest_source' = 'seed'),
      'all seeded readings are explicitly marked as seed data');
select
  ok (to_regprocedure('public.ingest_telemetry(text,text,timestamp with time zone,jsonb)') is not null,
    'telemetry ingestion RPC exists');
select
  ok (to_regprocedure('public.ingest_gateway_status(text,text,timestamp with time zone,text)') is not null,
    'gateway status RPC exists');
select
  ok (coalesce(has_function_privilege('service_role', to_regprocedure('public.ingest_telemetry(text,text,timestamp with time zone,jsonb)'), 'EXECUTE'), false),
    'service_role can execute telemetry ingestion');
select
  ok (not coalesce(has_function_privilege('anon', to_regprocedure('public.ingest_telemetry(text,text,timestamp with time zone,jsonb)'), 'EXECUTE'), false),
    'anon cannot execute telemetry ingestion');
select
  ok (not coalesce(has_function_privilege('authenticated', to_regprocedure('public.ingest_telemetry(text,text,timestamp with time zone,jsonb)'), 'EXECUTE'), false),
    'authenticated cannot execute telemetry ingestion');
select
  ok (coalesce(has_function_privilege('service_role', to_regprocedure('public.ingest_gateway_status(text,text,timestamp with time zone,text)'), 'EXECUTE'), false),
    'service_role can execute gateway status ingestion');
select
  ok (not coalesce(has_function_privilege('anon', to_regprocedure('public.ingest_gateway_status(text,text,timestamp with time zone,text)'), 'EXECUTE'), false),
    'anon cannot execute gateway status ingestion');
select
  ok (not coalesce(has_function_privilege('authenticated', to_regprocedure('public.ingest_gateway_status(text,text,timestamp with time zone,text)'), 'EXECUTE'), false),
    'authenticated cannot execute gateway status ingestion');
set local role service_role;
select
  lives_ok ($$
    select
      public.ingest_telemetry ('TEST-MQTT-GH', 'TEST-MQTT-NODE', '2026-11-13T08:30:00Z'::timestamptz, '[
                {"metric":"air_temperature","value":24.6,"unit":"°C","quality":"good"},
                {"metric":"air_humidity","value":67.2,"unit":"%","quality":"good"}
            ]'::jsonb) $$, 'service_role can ingest a valid telemetry batch');
select
  is ((
      select
        count(*)::integer
      from
        public.sensor_readings
      where
        device_id = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000002'), 2, 'valid batch writes both readings');
select
  is ((
      select
        count(*)::integer
      from
        public.sensor_readings as reading
      where
        reading.device_id = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000002'
        and to_jsonb (reading) ->> 'ingest_source' = 'mqtt'),
      2,
      'ingested readings are marked mqtt');
select
  lives_ok ($$
    select
      public.ingest_telemetry ('TEST-MQTT-GH', 'TEST-MQTT-NODE', '2026-11-13T08:30:00Z'::timestamptz, '[
            {"metric":"air_temperature","value":25.1,"unit":"°C","quality":"good"},
            {"metric":"air_humidity","value":66.8,"unit":"%","quality":"good"}
        ]'::jsonb) $$, 'duplicate event keys are accepted as idempotent upserts');
select
  is ((
      select
        count(*)::integer
      from
        public.sensor_readings
      where
        device_id = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000002'), 2, 'duplicate event keys leave one row per metric and timestamp');
select
  throws_ok ($$ select public.ingest_telemetry('UNKNOWN-GH', 'TEST-MQTT-NODE', now(), '[{"metric":"air_temperature","value":20,"unit":"°C","quality":"good"}]'::jsonb) $$, 'P0001', 'greenhouse or sensor node not found', 'wrong greenhouse is rejected');
select
  throws_ok ($$ select public.ingest_telemetry('TEST-MQTT-GH', 'UNKNOWN-NODE', now(), '[{"metric":"air_temperature","value":20,"unit":"°C","quality":"good"}]'::jsonb) $$, 'P0001', 'greenhouse or sensor node not found', 'unknown node is rejected');
select
  throws_ok ($$ select public.ingest_telemetry('TEST-MQTT-GH', 'TEST-MQTT-GW', now(), '[{"metric":"air_temperature","value":20,"unit":"°C","quality":"good"}]'::jsonb) $$, 'P0001', 'greenhouse or sensor node not found', 'gateway cannot be used as a sensor node');
select
  throws_ok ($$ select public.ingest_telemetry('TEST-MQTT-GH', 'TEST-MQTT-UNGATEWAYED', now(), '[{"metric":"air_temperature","value":20,"unit":"°C","quality":"good"}]'::jsonb) $$, 'P0001', 'sensor node gateway is not registered in the greenhouse', 'sensor node must have a registered gateway');
select
  throws_ok ($$ select public.ingest_telemetry('TEST-MQTT-GH', 'TEST-MQTT-OTHER-NODE', now(), '[{"metric":"air_temperature","value":20,"unit":"°C","quality":"good"}]'::jsonb) $$, 'P0001', 'greenhouse or sensor node not found', 'node from a different greenhouse is rejected');
select
  throws_ok ($$ select public.ingest_telemetry('TEST-MQTT-GH', 'TEST-MQTT-NODE', now(), '[{"metric":"unknown_metric","value":20,"unit":"°C","quality":"good"}]'::jsonb) $$, '22023', 'invalid metric or unit', 'unknown metric is rejected');
select
  throws_ok ($$ select public.ingest_telemetry('TEST-MQTT-GH', 'TEST-MQTT-NODE', now(), '[{"metric":"air_temperature","value":20,"unit":"%","quality":"good"}]'::jsonb) $$, '22023', 'invalid metric or unit', 'unit mismatch is rejected');
select
  throws_ok ($$ select public.ingest_telemetry('TEST-MQTT-GH', 'TEST-MQTT-NODE', now(), '[{"metric":"air_temperature","value":20,"unit":"°C","quality":"unknown"}]'::jsonb) $$, '22023', 'invalid quality', 'invalid quality is rejected');
select
  throws_ok ($$ select public.ingest_telemetry('TEST-MQTT-GH', 'TEST-MQTT-NODE', now(), '[{"metric":null,"value":20,"unit":"°C","quality":"good"}]'::jsonb) $$, '22023', 'invalid measurement fields', 'null metric is rejected as invalid input');
select
  throws_ok ($$ select public.ingest_telemetry('TEST-MQTT-GH', 'TEST-MQTT-NODE', now(), '[{"metric":"air_temperature","value":20,"unit":"°C","quality":null}]'::jsonb) $$, '22023', 'invalid measurement fields', 'null quality is rejected as invalid input');
select
  throws_ok ($$ select public.ingest_telemetry('TEST-MQTT-GH', 'TEST-MQTT-NODE', now(), '[]'::jsonb) $$, '22023', 'measurement batch must contain one to four entries', 'empty measurement batch is rejected');
select
  throws_ok ($$ select public.ingest_telemetry('TEST-MQTT-GH', 'TEST-MQTT-NODE', now(), '[{"metric":"air_temperature","value":20,"unit":"°C","quality":"good"},{"metric":"air_humidity","value":50,"unit":"%","quality":"good"},{"metric":"soil_moisture","value":40,"unit":"%","quality":"good"},{"metric":"light_intensity","value":1200,"unit":"lx","quality":"good"},{"metric":"air_temperature","value":21,"unit":"°C","quality":"good"}]'::jsonb) $$, '22023', 'measurement batch must contain one to four entries', 'oversized measurement batch is rejected');
select
  throws_ok ($$ select public.ingest_telemetry('TEST-MQTT-GH', 'TEST-MQTT-NODE', now(), '[{"metric":"air_temperature","value":20,"unit":"°C","quality":"good"},{"metric":"air_temperature","value":21,"unit":"°C","quality":"good"}]'::jsonb) $$, '22023', 'duplicate metric in measurement batch', 'duplicate metrics in one batch are rejected');
select
  throws_ok ($$ select public.ingest_telemetry('TEST-MQTT-GH', 'TEST-MQTT-NODE', now(), '[{"metric":"air_temperature","value":20,"unit":"°C","quality":"good","device_code":"SPOOFED"}]'::jsonb) $$, '22023', 'measurement fields are invalid', 'extra measurement fields are rejected');
select
  is ((
      select
        count(*)::integer
      from
        public.sensor_readings
      where
        device_id = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000002'), 2, 'invalid batches create no additional readings');
select
  throws_ok ($$ select public.ingest_gateway_status('TEST-MQTT-GH', 'TEST-MQTT-GW', now(), 'unknown') $$, '22023', 'invalid gateway status', 'unknown gateway status is rejected');
select
  throws_ok ($$ select public.ingest_gateway_status('TEST-MQTT-GH', 'TEST-MQTT-GW', now(), null) $$, '22023', 'invalid gateway status', 'null gateway status is rejected');
select
  lives_ok ($$ select public.ingest_gateway_status('TEST-MQTT-GH', 'TEST-MQTT-GW', '2026-11-13T08:35:00Z'::timestamptz, 'online') $$, 'registered gateway status can be updated');
select
  is ((
      select
        status
      from
        public.devices
      where
        code = 'TEST-MQTT-GW'), 'online', 'gateway status is updated');
select
  is ((
      select
        last_seen_at
      from
        public.devices
      where
        code = 'TEST-MQTT-GW'), '2026-11-13T08:35:00Z'::timestamptz, 'gateway last-seen time is updated from its report');
select
  is ((
      select
        status
      from
        public.devices
      where
        code = 'TEST-MQTT-NODE'), 'online', 'telemetry ingestion updates the associated sensor node status');
reset role;
update
  public.devices
set
  status = 'offline',
  last_seen_at = '2026-11-13T08:50:00Z'::timestamptz
where
  code = 'TEST-MQTT-NODE';
set local role service_role;
select
  lives_ok ($$
    select
      public.ingest_telemetry ('TEST-MQTT-GH', 'TEST-MQTT-NODE', '2026-11-13T08:35:00Z'::timestamptz, '[{"metric":"air_temperature","value":24.0,"unit":"°C","quality":"good"}]'::jsonb) $$, 'older telemetry can be stored without refreshing device presence');
select
  is ((
      select
        status
      from
        public.devices
      where
        code = 'TEST-MQTT-NODE'), 'offline', 'older telemetry does not mark an offline node online');
select
  is ((
      select
        last_seen_at
      from
        public.devices
      where
        code = 'TEST-MQTT-NODE'), '2026-11-13T08:50:00Z'::timestamptz, 'older telemetry does not move node last-seen time backwards');
reset role;
select
  *
from
  finish ();
rollback;
