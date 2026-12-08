begin;
select
  plan (62);
create function pg_temp.current_user_is_operator_status ()
  returns boolean
  language plpgsql
  as $function$
declare
  operator_status boolean;
begin
  execute 'select public.current_user_is_operator()' into operator_status;
  return operator_status;
exception
  when undefined_function then
    return null;
end;
$function$;
insert into public.greenhouses (id, code, name, province, city, crop, responsible_person)
  values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'TEST-OPS-REAL', 'Operations Access Test Greenhouse', 'Test', 'Test', 'Tomato', 'Test Fixture');
insert into public.devices (id, greenhouse_id, code, name, device_type, protocol, hardware_model, status)
  values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'TEST-OPS-NODE', 'Operations Access Test Node', 'sensor_node', 'zigbee', 'Test STM32 Node', 'online');
insert into public.sensor_readings (id, device_id, metric, value, unit, recorded_at)
  values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'soil_moisture', 31.5, '%', now() - interval '10 minutes');
insert into public.alarms (id, greenhouse_id, device_id, metric, severity, title, details, actual_value, threshold_value, status, opened_at)
  values ('33333333-3333-4333-8333-333333333333', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'soil_moisture', 'warning', 'Operations Access Test Alarm', 'Synthetic fixture for dashboard authorization tests.', 31.5, 35.0, 'open', now() - interval '5 minutes');
do $fixture$
begin
  if to_regclass('private.operator_allowlist') is not null then
    execute $insert$
            insert into private.operator_allowlist (user_id)
            values ('11111111-1111-4111-8111-111111111111')
            on conflict (user_id) do nothing
        $insert$;
  end if;
end
$fixture$;
select
  has_column ('public', 'greenhouses', 'is_demo', 'greenhouses identifies demo data');
select
  is ((
      select
        pg_get_expr(default_value.adbin, default_value.adrelid)
      from
        pg_attribute as column_info
        join pg_attrdef as default_value on default_value.adrelid = column_info.attrelid
          and default_value.adnum = column_info.attnum
      where
        column_info.attrelid = 'public.greenhouses'::regclass
        and column_info.attname = 'is_demo'
        and not column_info.attisdropped),
      'false',
      'new greenhouses default to non-demo data');
select
  ok (coalesce((
      select
        (to_jsonb (greenhouse) ->> 'is_demo') = 'true'
      from public.greenhouses as greenhouse
      where
        greenhouse.code = 'YC-TOMATO-01'), false), 'the seeded Yuncheng greenhouse is demo data');
select
  has_table ('private', 'operator_allowlist', 'private operator allowlist exists');
select
  ok (to_regprocedure('private.is_operator()') is not null,
    'the operator authorization helper exists');
select
  ok (to_regprocedure('public.current_user_is_operator()') is not null,
    'the caller-only public operator status RPC exists');
select
  ok (coalesce((
      select
        procedure_info.provolatile = 's'
        and procedure_info.prosecdef
        and procedure_info.proconfig @> array['search_path=pg_catalog']
      from pg_proc as procedure_info
      where procedure_info.oid = to_regprocedure('public.current_user_is_operator()')), false),
    'the public operator status RPC is stable, definer-scoped, and uses a fixed trusted search path');
select
  ok (to_regprocedure('public.current_user_is_operator()') is not null
    and not coalesce(has_function_privilege('anon', to_regprocedure('public.current_user_is_operator()')::oid, 'EXECUTE'), false),
    'anon cannot execute the public operator status RPC');
select
  ok (to_regprocedure('public.current_user_is_operator()') is not null
    and not exists (
      select
        1
      from pg_proc as procedure_info
      cross join lateral aclexplode(coalesce(procedure_info.proacl, acldefault('f', procedure_info.proowner))) as privilege
      where procedure_info.oid = to_regprocedure('public.current_user_is_operator()')
        and privilege.grantee = 0
        and privilege.privilege_type = 'EXECUTE'),
    'PUBLIC has no execute grant on the public operator status RPC');
select
  ok (coalesce(to_regprocedure('public.current_user_is_operator()') is not null
    and has_function_privilege('authenticated', to_regprocedure('public.current_user_is_operator()')::oid, 'EXECUTE'), false),
    'authenticated users can execute the public operator status RPC');
select
  ok (coalesce((
      select
        procedure_info.prosecdef
        and procedure_info.proconfig @> array['search_path=pg_catalog']
      from pg_proc as procedure_info
      where
        procedure_info.oid = to_regprocedure('private.is_operator()')), false),
    'the operator authorization helper is definer-scoped with a fixed trusted search path');
select
  ok (coalesce((
      select
        relation.relrowsecurity
      from pg_class as relation
      where
        relation.oid = to_regclass('private.operator_allowlist')), false),
    'RLS is enabled on the operator allowlist');
select
  ok (not coalesce(has_table_privilege('anon', to_regclass('private.operator_allowlist'), 'SELECT'), false),
    'anon cannot read the operator allowlist');
select
  ok (not coalesce(has_table_privilege('authenticated', to_regclass('private.operator_allowlist'), 'SELECT'), false),
    'authenticated cannot read the operator allowlist directly');
set local role anon;
select
  is ((
      select
        count(*)::integer
      from
        public.greenhouses
      where
        code = 'YC-TOMATO-01'), 1, 'anon can read the demo greenhouse');
select
  is ((
      select
        count(*)::integer
      from
        public.greenhouses
      where
        code = 'TEST-OPS-REAL'), 0, 'anon cannot read a non-demo greenhouse');
select
  is ((
      select
        count(*)::integer
      from
        public.devices
      where
        code = 'TEST-OPS-NODE'), 0, 'anon cannot read a device under a non-demo greenhouse');
select
  is ((
      select
        count(*)::integer
      from
        public.sensor_readings as reading
      where
        reading.device_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 0, 'anon cannot read measurements under a non-demo greenhouse');
select
  is ((
      select
        count(*)::integer
      from
        public.alarms
      where
        id = '33333333-3333-4333-8333-333333333333'), 0, 'anon cannot read alarms under a non-demo greenhouse');
reset role;
select
  set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
set local role authenticated;
select
  set_config('request.jwt.claims', '{}', true);
select
  is (pg_temp.current_user_is_operator_status(), false, 'the operator status RPC returns false without an authenticated user ID');
select
  set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select
  is (pg_temp.current_user_is_operator_status(), false, 'a signed-in non-operator receives a false operator status');
select
  is ((
      select
        count(*)::integer
      from
        public.greenhouses
      where
        code = 'YC-TOMATO-01'), 1, 'an authenticated non-operator can read demo data');
select
  is ((
      select
        count(*)::integer
      from
        public.greenhouses
      where
        code = 'TEST-OPS-REAL'), 0, 'an authenticated non-operator cannot read a non-demo greenhouse');
select
  is ((
      select
        count(*)::integer
      from
        public.devices
      where
        code = 'TEST-OPS-NODE'), 0, 'an authenticated non-operator cannot read a non-demo device');
select
  is ((
      select
        count(*)::integer
      from
        public.sensor_readings as reading
      where
        reading.device_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 0, 'an authenticated non-operator cannot read non-demo measurements');
select
  is ((
      select
        count(*)::integer
      from
        public.alarms
      where
        id = '33333333-3333-4333-8333-333333333333'), 0, 'an authenticated non-operator cannot read non-demo alarms');
reset role;
select
  set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select
  is (pg_temp.current_user_is_operator_status(), true, 'the allowlisted operator receives a true operator status');
select
  is ((
      select
        count(*)::integer
      from
        public.greenhouses
      where
        code = 'TEST-OPS-REAL'), 1, 'the allowlisted operator can read non-demo greenhouses');
select
  is ((
      select
        count(*)::integer
      from
        public.devices
      where
        code = 'TEST-OPS-NODE'), 1, 'the allowlisted operator can read non-demo devices');
select
  is ((
      select
        count(*)::integer
      from
        public.sensor_readings as reading
      where
        reading.device_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 1, 'the allowlisted operator can read non-demo measurements');
select
  is ((
      select
        count(*)::integer
      from
        public.alarms
      where
        id = '33333333-3333-4333-8333-333333333333'), 1, 'the allowlisted operator can read non-demo alarms');
reset role;
select
  ok (not has_table_privilege('authenticated', 'public.alarms', 'UPDATE'),
    'authenticated has no direct alarm UPDATE privilege');
select
  ok (not coalesce(has_function_privilege('anon', to_regprocedure('public.acknowledge_alarm(uuid)')::oid, 'EXECUTE'), false),
    'anon cannot execute acknowledge_alarm');
select
  ok (not coalesce(has_function_privilege('anon', to_regprocedure('public.resolve_alarm(uuid)')::oid, 'EXECUTE'), false),
    'anon cannot execute resolve_alarm');
select
  ok (to_regprocedure('public.delete_resolved_alarm(uuid)') is not null,
    'the resolved-alarm deletion RPC exists');
select
  ok (not coalesce(has_function_privilege('anon', to_regprocedure('public.delete_resolved_alarm(uuid)')::oid, 'EXECUTE'), false),
    'anon cannot execute delete_resolved_alarm');
select
  ok (not exists (
      select
        1
      from
        pg_proc as procedure_info
      cross join lateral aclexplode(coalesce(procedure_info.proacl, acldefault('f', procedure_info.proowner))) as privilege
    where
      procedure_info.oid = to_regprocedure('public.acknowledge_alarm(uuid)')
      and privilege.grantee = 0
      and privilege.privilege_type = 'EXECUTE'),
    'PUBLIC has no implicit execute grant on acknowledge_alarm');
select
  ok (not exists (
      select
        1
      from
        pg_proc as procedure_info
      cross join lateral aclexplode(coalesce(procedure_info.proacl, acldefault('f', procedure_info.proowner))) as privilege
    where
      procedure_info.oid = to_regprocedure('public.resolve_alarm(uuid)')
      and privilege.grantee = 0
      and privilege.privilege_type = 'EXECUTE'),
    'PUBLIC has no implicit execute grant on resolve_alarm');
select
  ok (not exists (
      select
        1
      from
        pg_proc as procedure_info
      cross join lateral aclexplode(coalesce(procedure_info.proacl, acldefault('f', procedure_info.proowner))) as privilege
    where
      procedure_info.oid = to_regprocedure('public.delete_resolved_alarm(uuid)')
      and privilege.grantee = 0
      and privilege.privilege_type = 'EXECUTE'),
    'PUBLIC has no implicit execute grant on delete_resolved_alarm');
select
  ok (coalesce(has_function_privilege('authenticated', to_regprocedure('public.acknowledge_alarm(uuid)')::oid, 'EXECUTE'), false),
    'authenticated can execute acknowledge_alarm');
select
  ok (coalesce(has_function_privilege('authenticated', to_regprocedure('public.resolve_alarm(uuid)')::oid, 'EXECUTE'), false),
    'authenticated can execute resolve_alarm');
select
  ok (coalesce(has_function_privilege('authenticated', to_regprocedure('public.delete_resolved_alarm(uuid)')::oid, 'EXECUTE'), false),
    'authenticated can execute delete_resolved_alarm');
select
  ok (coalesce((
      select
        procedure_info.prosecdef
        and procedure_info.proconfig @> array['search_path=pg_catalog']
      from pg_proc as procedure_info
      where
        procedure_info.oid = to_regprocedure('public.acknowledge_alarm(uuid)')), false),
    'acknowledge_alarm is definer-scoped with a fixed trusted search path');
select
  ok (coalesce((
      select
        procedure_info.prosecdef
        and procedure_info.proconfig @> array['search_path=pg_catalog']
      from pg_proc as procedure_info
      where
        procedure_info.oid = to_regprocedure('public.resolve_alarm(uuid)')), false),
    'resolve_alarm is definer-scoped with a fixed trusted search path');
select
  ok (coalesce((
      select
        procedure_info.prosecdef
        and procedure_info.proconfig @> array['search_path=pg_catalog']
      from pg_proc as procedure_info
      where procedure_info.oid = to_regprocedure('public.delete_resolved_alarm(uuid)')), false),
    'delete_resolved_alarm is definer-scoped with a fixed trusted search path');
select
  ok (not has_table_privilege('authenticated', 'public.alarms', 'DELETE'),
    'authenticated has no direct alarm DELETE privilege');
reset role;
set local role anon;
select
  throws_ok ($$ select public.delete_resolved_alarm('33333333-3333-4333-8333-333333333333'::uuid) $$,
    '42501', 'permission denied for function delete_resolved_alarm', 'anon cannot delete an alarm');
reset role;
select
  set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
set local role authenticated;
select
  throws_ok ($$ select public.acknowledge_alarm('33333333-3333-4333-8333-333333333333'::uuid) $$, '42501', 'operator access required', 'a non-operator cannot acknowledge an alarm');
select
  throws_ok ($$ select public.delete_resolved_alarm('33333333-3333-4333-8333-333333333333'::uuid) $$, '42501', 'operator access required', 'a non-operator cannot delete an alarm');
reset role;
select
  set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select
  throws_ok ($$ select public.delete_resolved_alarm('33333333-3333-4333-8333-333333333333'::uuid) $$,
    'P0001', 'alarm must be resolved before deletion', 'an open alarm cannot be deleted');
select
  throws_ok ($$ select public.resolve_alarm('33333333-3333-4333-8333-333333333333'::uuid) $$, 'P0001', 'alarm must be acknowledged before resolution', 'an open alarm cannot be resolved directly');
select
  lives_ok ($$ select public.acknowledge_alarm('33333333-3333-4333-8333-333333333333'::uuid) $$, 'the operator can acknowledge an open alarm');
select
  is ((
      select
        status
      from
        public.alarms
      where
        id = '33333333-3333-4333-8333-333333333333'), 'acknowledged', 'acknowledgement advances the alarm state');
select
  ok ((
      select
        acknowledged_at is not null
        and acknowledged_by = '运维账号'
      from
        public.alarms
      where
        id = '33333333-3333-4333-8333-333333333333'), 'acknowledgement records its time and generic operator label');
select
  throws_ok ($$ select public.acknowledge_alarm('33333333-3333-4333-8333-333333333333'::uuid) $$, 'P0001', 'alarm must be open before acknowledgement', 'an acknowledged alarm cannot be acknowledged twice');
select
  lives_ok ($$ select public.resolve_alarm('33333333-3333-4333-8333-333333333333'::uuid) $$, 'the operator can resolve an acknowledged alarm');
select
  is ((
      select
        status
      from
        public.alarms
      where
        id = '33333333-3333-4333-8333-333333333333'), 'resolved', 'resolution advances the alarm state');
select
  ok ((
      select
        resolved_at is not null
      from
        public.alarms
      where
        id = '33333333-3333-4333-8333-333333333333'), 'resolution records its time');
select
  throws_ok ($$ select public.resolve_alarm('33333333-3333-4333-8333-333333333333'::uuid) $$, 'P0001', 'alarm must be acknowledged before resolution', 'a resolved alarm cannot be resolved twice');
select
  lives_ok ($$ select public.delete_resolved_alarm('33333333-3333-4333-8333-333333333333'::uuid) $$,
    'the operator can delete a resolved alarm');
select
  is ((
      select count(*)::integer
      from public.alarms
      where id = '33333333-3333-4333-8333-333333333333'), 0,
    'resolved alarm deletion removes only the selected record');
select
  throws_ok ($$ update
      public.alarms
    set
      title = 'modified by client'
      where
        id = '33333333-3333-4333-8333-333333333333' $$, '42501', 'permission denied for table alarms', 'even the operator cannot update alarms directly');
reset role;
select
  *
from
  finish ();
rollback;
