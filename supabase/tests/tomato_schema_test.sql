begin;
select
  plan (18);
insert into public.greenhouses (code, name, province, city, crop, responsible_person)
  values ('TEST-GATEWAY-CONSTRAINT-GH', 'Constraint Test Greenhouse', 'Test', 'Test', 'Tomato', 'Test');
insert into public.devices (greenhouse_id, code, name, device_type, protocol, hardware_model, status)
select
  greenhouse.id,
  'TEST-NON-GATEWAY-PARENT',
  'Invalid Gateway Parent Fixture',
  'sensor_node',
  'zigbee',
  'Test Fixture',
  'offline'
from
  public.greenhouses as greenhouse
where
  greenhouse.code = 'TEST-GATEWAY-CONSTRAINT-GH';
insert into public.devices (greenhouse_id, code, name, device_type, protocol, hardware_model, status)
select
  greenhouse.id,
  'TEST-GATEWAY-PARENT',
  'Gateway Fixture',
  'gateway',
  'ethernet',
  'Test Fixture',
  'offline'
from
  public.greenhouses as greenhouse
where
  greenhouse.code = 'TEST-GATEWAY-CONSTRAINT-GH';
insert into public.devices (greenhouse_id, code, name, device_type, protocol, hardware_model, gateway_id, status)
select
  greenhouse.id,
  'TEST-VALID-GATEWAY-CHILD',
  'Valid Gateway Child Fixture',
  'sensor_node',
  'zigbee',
  'Test Fixture',
  gateway.id,
  'offline'
from
  public.greenhouses as greenhouse
  join public.devices as gateway on gateway.code = 'TEST-GATEWAY-PARENT'
where
  greenhouse.code = 'TEST-GATEWAY-CONSTRAINT-GH';
select
  has_table ('public', 'greenhouses', 'greenhouses exists');
select
  has_table ('public', 'devices', 'devices exists');
select
  has_table ('public', 'sensor_readings', 'sensor_readings exists');
select
  has_table ('public', 'alarms', 'alarms exists');
select
  ok (coalesce((
      select
        relrowsecurity
      from pg_class
      where
        oid = to_regclass('public.greenhouses')), false),
    'RLS enabled on greenhouses');
select
  ok (coalesce((
      select
        relrowsecurity
      from pg_class
      where
        oid = to_regclass('public.devices')), false),
    'RLS enabled on devices');
select
  ok (coalesce((
      select
        relrowsecurity
      from pg_class
      where
        oid = to_regclass('public.sensor_readings')), false),
    'RLS enabled on sensor_readings');
select
  ok (coalesce((
      select
        relrowsecurity
      from pg_class
      where
        oid = to_regclass('public.alarms')), false),
    'RLS enabled on alarms');
select
  ok (exists (
      select
        1
      from
        pg_policies
      where
        schemaname = 'public'
        and tablename = 'greenhouses'
        and policyname = 'demo_read_greenhouses'
        and cmd = 'SELECT'
        and roles @> array['anon'::name, 'authenticated'::name]
        and qual is not null
        and qual <> 'true'),
      'greenhouses has a row-restricted demo read policy');
select
  ok (exists (
      select
        1
      from
        pg_policies
      where
        schemaname = 'public'
        and tablename = 'devices'
        and policyname = 'demo_read_devices'
        and cmd = 'SELECT'
        and roles @> array['anon'::name, 'authenticated'::name]
        and qual is not null
        and qual <> 'true'),
      'devices has a row-restricted demo read policy');
select
  ok (exists (
      select
        1
      from
        pg_policies
      where
        schemaname = 'public'
        and tablename = 'sensor_readings'
        and policyname = 'demo_read_sensor_readings'
        and cmd = 'SELECT'
        and roles @> array['anon'::name, 'authenticated'::name]
        and qual is not null
        and qual <> 'true'),
      'sensor_readings has a row-restricted demo read policy');
select
  ok (exists (
      select
        1
      from
        pg_policies
      where
        schemaname = 'public'
        and tablename = 'alarms'
        and policyname = 'demo_read_alarms'
        and cmd = 'SELECT'
        and roles @> array['anon'::name, 'authenticated'::name]
        and qual is not null
        and qual <> 'true'),
      'alarms has a row-restricted demo read policy');
select
  ok (coalesce(has_table_privilege('anon', to_regclass('public.greenhouses'), 'SELECT'), false)
    and coalesce(has_table_privilege('authenticated', to_regclass('public.greenhouses'), 'SELECT'), false)
    and not coalesce(has_table_privilege('anon', to_regclass('public.greenhouses'), 'INSERT'), false)
    and not coalesce(has_table_privilege('authenticated', to_regclass('public.greenhouses'), 'INSERT'), false)
    and not coalesce(has_table_privilege('anon', to_regclass('public.greenhouses'), 'UPDATE'), false)
    and not coalesce(has_table_privilege('authenticated', to_regclass('public.greenhouses'), 'UPDATE'), false)
    and not coalesce(has_table_privilege('anon', to_regclass('public.greenhouses'), 'DELETE'), false)
    and not coalesce(has_table_privilege('authenticated', to_regclass('public.greenhouses'), 'DELETE'), false),
    'public roles are read-only on greenhouses');
select
  ok (coalesce(has_table_privilege('anon', to_regclass('public.devices'), 'SELECT'), false)
    and coalesce(has_table_privilege('authenticated', to_regclass('public.devices'), 'SELECT'), false)
    and not coalesce(has_table_privilege('anon', to_regclass('public.devices'), 'INSERT'), false)
    and not coalesce(has_table_privilege('authenticated', to_regclass('public.devices'), 'INSERT'), false)
    and not coalesce(has_table_privilege('anon', to_regclass('public.devices'), 'UPDATE'), false)
    and not coalesce(has_table_privilege('authenticated', to_regclass('public.devices'), 'UPDATE'), false)
    and not coalesce(has_table_privilege('anon', to_regclass('public.devices'), 'DELETE'), false)
    and not coalesce(has_table_privilege('authenticated', to_regclass('public.devices'), 'DELETE'), false),
    'public roles are read-only on devices');
select
  ok (coalesce(has_table_privilege('anon', to_regclass('public.sensor_readings'), 'SELECT'), false)
    and coalesce(has_table_privilege('authenticated', to_regclass('public.sensor_readings'), 'SELECT'), false)
    and not coalesce(has_table_privilege('anon', to_regclass('public.sensor_readings'), 'INSERT'), false)
    and not coalesce(has_table_privilege('authenticated', to_regclass('public.sensor_readings'), 'INSERT'), false)
    and not coalesce(has_table_privilege('anon', to_regclass('public.sensor_readings'), 'UPDATE'), false)
    and not coalesce(has_table_privilege('authenticated', to_regclass('public.sensor_readings'), 'UPDATE'), false)
    and not coalesce(has_table_privilege('anon', to_regclass('public.sensor_readings'), 'DELETE'), false)
    and not coalesce(has_table_privilege('authenticated', to_regclass('public.sensor_readings'), 'DELETE'), false),
    'public roles are read-only on sensor_readings');
select
  ok (coalesce(has_table_privilege('anon', to_regclass('public.alarms'), 'SELECT'), false)
    and coalesce(has_table_privilege('authenticated', to_regclass('public.alarms'), 'SELECT'), false)
    and not coalesce(has_table_privilege('anon', to_regclass('public.alarms'), 'INSERT'), false)
    and not coalesce(has_table_privilege('authenticated', to_regclass('public.alarms'), 'INSERT'), false)
    and not coalesce(has_table_privilege('anon', to_regclass('public.alarms'), 'UPDATE'), false)
    and not coalesce(has_table_privilege('authenticated', to_regclass('public.alarms'), 'UPDATE'), false)
    and not coalesce(has_table_privilege('anon', to_regclass('public.alarms'), 'DELETE'), false)
    and not coalesce(has_table_privilege('authenticated', to_regclass('public.alarms'), 'DELETE'), false),
    'public roles are read-only on alarms');
select
  throws_ok ($$ insert into public.devices (greenhouse_id, code, name, device_type, protocol, hardware_model, gateway_id, status)
    select
      greenhouse.id, 'TEST-INVALID-GATEWAY-CHILD', 'Invalid Gateway Child', 'sensor_node', 'zigbee', 'Test Fixture', parent.id, 'offline' from public.greenhouses as greenhouse
      join public.devices as parent on parent.code = 'TEST-NON-GATEWAY-PARENT'
      where
        greenhouse.code = 'TEST-GATEWAY-CONSTRAINT-GH' $$, '23514', 'gateway_id must reference a gateway device', 'sensor nodes cannot reference another sensor node as their gateway');
select
  throws_ok ($$ update
      public.devices
    set
      device_type = 'sensor_node'
      where
        code = 'TEST-GATEWAY-PARENT' $$, '23514', 'device type cannot change while gateway sensor nodes reference it', 'a gateway referenced by sensor nodes cannot change to a sensor node');
select
  *
from
  finish ();
rollback;
