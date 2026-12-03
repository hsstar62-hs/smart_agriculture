begin;
select no_plan();

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'alarm-admin@example.test', crypt('test-password', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('22222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'alarm-operator@example.test', crypt('test-password', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('55555555-5555-4555-8555-555555555555', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'alarm-second-admin@example.test', crypt('test-password', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}', '{}');

insert into private.operator_allowlist (user_id)
values ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222'), ('55555555-5555-4555-8555-555555555555')
on conflict (user_id) do nothing;

insert into private.operator_admin_allowlist (user_id)
values ('11111111-1111-4111-8111-111111111111'), ('55555555-5555-4555-8555-555555555555')
on conflict (user_id) do nothing;

insert into public.greenhouses (id, code, name, province, city, crop, responsible_person, is_demo)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'SIM-ALARM-DEMO', '模拟告警测试温室', 'Test', 'Test', 'Tomato', 'Test Fixture', true),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'SIM-ALARM-REAL', '非演示告警测试温室', 'Test', 'Test', 'Tomato', 'Test Fixture', false);

insert into public.devices (id, greenhouse_id, code, name, device_type, protocol, hardware_model, status, status_source, last_seen_at)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'SIM-ALARM-SENSOR', '模拟告警测试传感器', 'sensor_node', 'wifi', 'Simulated alarm test sensor', 'online', 'simulated', now());

insert into public.device_sensor_channels (device_id, channel_code, metric, unit, height_reference)
values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'AIR-T', 'air_temperature', '°C', 'canopy_air'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'SOIL-M', 'soil_moisture', '%', 'root_depth');

insert into public.alarms (id, greenhouse_id, device_id, metric, severity, title, details, actual_value, threshold_value, status, opened_at, acknowledged_at, acknowledged_by, resolved_at)
values
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, 'soil_moisture', 'warning', 'Resolved simulated alarm', 'lifecycle test', 30, 35, 'resolved', now() - interval '2 minutes', now() - interval '90 seconds', 'Test Operator', now() - interval '1 minute'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, 'soil_moisture', 'warning', 'Open simulated alarm', 'lifecycle test', 30, 35, 'open', now() - interval '2 minutes', null, null, null),
  ('ffffffff-ffff-4fff-8fff-ffffffffffff', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, 'soil_moisture', 'warning', 'Acknowledged simulated alarm', 'lifecycle test', 30, 35, 'acknowledged', now() - interval '2 minutes', now() - interval '1 minute', 'Test Operator', null),
  ('12121212-1212-4212-8212-121212121212', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, 'air_temperature', 'warning', 'Rule alarm', 'lifecycle test', 33, 32, 'resolved', now() - interval '2 minutes', now() - interval '90 seconds', 'Test Operator', now() - interval '1 minute'),
  ('13131313-1313-4313-8313-131313131313', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, 'soil_moisture', 'warning', 'Boundary simulated alarm', 'lifecycle test', 30, 35, 'resolved', now() - interval '2 minutes', now() - interval '90 seconds', 'Test Operator', now() - interval '1 minute'),
  ('14141414-1414-4414-8414-141414141414', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, 'soil_moisture', 'warning', 'Expired simulated alarm', 'lifecycle test', 30, 35, 'resolved', now() - interval '2 minutes', now() - interval '90 seconds', 'Test Operator', now() - interval '1 minute'),
  ('15151515-1515-4515-8515-151515151515', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, 'soil_moisture', 'warning', 'Second-admin simulated alarm', 'lifecycle test', 30, 35, 'resolved', now() - interval '2 minutes', now() - interval '90 seconds', 'Test Operator', now() - interval '1 minute');

do $fixture$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'alarms' and column_name = 'source'
  ) then
    execute $update$
      update public.alarms set source = 'simulated'
      where id in (
        'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        'ffffffff-ffff-4fff-8fff-ffffffffffff',
        '13131313-1313-4313-8313-131313131313',
        '14141414-1414-4414-8414-141414141414',
        '15151515-1515-4515-8515-151515151515'
      )
    $update$;
  end if;
end;
$fixture$;

select has_column ('public', 'alarms', 'source', 'alarms identify whether a record is simulated or rule-generated');
select has_column ('public', 'alarms', 'deleted_at', 'alarms retain a reversible soft-delete timestamp');
select has_column ('public', 'alarms', 'deleted_by', 'alarms record who performed a reversible soft delete');
select ok (coalesce((select column_default like '%rule%' and is_nullable = 'NO' from information_schema.columns where table_schema = 'public' and table_name = 'alarms' and column_name = 'source'), false), 'existing and future alarms default to the rule source');

select ok (not has_table_privilege('anon', 'public.alarms', 'INSERT') and not has_table_privilege('authenticated', 'public.alarms', 'INSERT'), 'clients cannot insert alarms directly');
select ok (not has_table_privilege('anon', 'public.alarms', 'UPDATE') and not has_table_privilege('authenticated', 'public.alarms', 'UPDATE'), 'clients cannot update alarms directly');
select ok (not has_table_privilege('anon', 'public.alarms', 'DELETE') and not has_table_privilege('authenticated', 'public.alarms', 'DELETE'), 'clients cannot delete alarms directly');

select ok (to_regprocedure('public.create_simulated_alarm(uuid)') is not null, 'the simulated alarm creation RPC exists');
select ok (to_regprocedure('public.soft_delete_simulated_alarm(uuid)') is not null, 'the simulated alarm soft-delete RPC exists');
select ok (to_regprocedure('public.restore_simulated_alarm(uuid)') is not null, 'the simulated alarm restore RPC exists');
select ok (coalesce((
  select prosecdef and proconfig @> array['search_path=""']
  from pg_proc where oid = to_regprocedure('public.create_simulated_alarm(uuid)')
), false), 'creation RPC uses SECURITY DEFINER and an empty search path');
select ok (coalesce((
  select prosecdef and proconfig @> array['search_path=""']
  from pg_proc where oid = to_regprocedure('public.soft_delete_simulated_alarm(uuid)')
), false), 'soft-delete RPC uses SECURITY DEFINER and an empty search path');
select ok (coalesce((
  select prosecdef and proconfig @> array['search_path=""']
  from pg_proc where oid = to_regprocedure('public.restore_simulated_alarm(uuid)')
), false), 'restore RPC uses SECURITY DEFINER and an empty search path');

select ok (to_regprocedure('public.create_simulated_alarm(uuid)') is not null and not has_function_privilege('anon', to_regprocedure('public.create_simulated_alarm(uuid)')::oid, 'EXECUTE'), 'anon cannot execute the creation RPC');
select ok (to_regprocedure('public.soft_delete_simulated_alarm(uuid)') is not null and not has_function_privilege('anon', to_regprocedure('public.soft_delete_simulated_alarm(uuid)')::oid, 'EXECUTE'), 'anon cannot execute the soft-delete RPC');
select ok (to_regprocedure('public.restore_simulated_alarm(uuid)') is not null and not has_function_privilege('anon', to_regprocedure('public.restore_simulated_alarm(uuid)')::oid, 'EXECUTE'), 'anon cannot execute the restore RPC');
select ok (coalesce(has_function_privilege('authenticated', to_regprocedure('public.create_simulated_alarm(uuid)')::oid, 'EXECUTE'), false), 'authenticated callers can reach the creation RPC authorization check');
select ok (coalesce(has_function_privilege('authenticated', to_regprocedure('public.soft_delete_simulated_alarm(uuid)')::oid, 'EXECUTE'), false), 'authenticated callers can reach the soft-delete RPC authorization check');
select ok (coalesce(has_function_privilege('authenticated', to_regprocedure('public.restore_simulated_alarm(uuid)')::oid, 'EXECUTE'), false), 'authenticated callers can reach the restore RPC authorization check');
select ok (not exists (select 1 from pg_proc cross join lateral aclexplode(coalesce(proacl, acldefault('f', proowner))) as privilege where oid = to_regprocedure('public.create_simulated_alarm(uuid)') and privilege.grantee = 0 and privilege.privilege_type = 'EXECUTE'), 'PUBLIC has no execute grant on the creation RPC');
select ok (not exists (select 1 from pg_proc cross join lateral aclexplode(coalesce(proacl, acldefault('f', proowner))) as privilege where oid = to_regprocedure('public.soft_delete_simulated_alarm(uuid)') and privilege.grantee = 0 and privilege.privilege_type = 'EXECUTE'), 'PUBLIC has no execute grant on the soft-delete RPC');
select ok (not exists (select 1 from pg_proc cross join lateral aclexplode(coalesce(proacl, acldefault('f', proowner))) as privilege where oid = to_regprocedure('public.restore_simulated_alarm(uuid)') and privilege.grantee = 0 and privilege.privilege_type = 'EXECUTE'), 'PUBLIC has no execute grant on the restore RPC');

select set_config('request.jwt.claims', '{}', true);
set local role authenticated;
select throws_ok ($$select public.create_simulated_alarm('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid)$$, '42501', 'operator admin access required', 'an anonymous authenticated role cannot create simulated alarms');
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select throws_ok ($$select public.create_simulated_alarm('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid)$$, '42501', 'operator admin access required', 'a non-admin operator cannot create simulated alarms');
select throws_ok ($$select public.soft_delete_simulated_alarm('dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid)$$, '42501', 'operator admin access required', 'a non-admin operator cannot soft-delete simulated alarms');
reset role;

select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select lives_ok ($$select set_config('test.generated_simulated_alarm_id', public.create_simulated_alarm('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid)::text, true)$$, 'an administrator can create one simulated alarm in the demo greenhouse');
select throws_ok ($$select public.create_simulated_alarm('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid)$$, 'P0001', 'simulated alarms require a demo greenhouse', 'an administrator cannot generate simulated alarms in a non-demo greenhouse');
select throws_ok ($$select public.soft_delete_simulated_alarm(current_setting('test.generated_simulated_alarm_id')::uuid)$$, 'P0001', 'only resolved simulated alarms can be deleted', 'an open generated alarm cannot be deleted');
select throws_ok ($$select public.soft_delete_simulated_alarm('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'::uuid)$$, 'P0001', 'only resolved simulated alarms can be deleted', 'an open simulated alarm cannot be deleted');
select throws_ok ($$select public.soft_delete_simulated_alarm('ffffffff-ffff-4fff-8fff-ffffffffffff'::uuid)$$, 'P0001', 'only resolved simulated alarms can be deleted', 'an acknowledged simulated alarm cannot be deleted');
select throws_ok ($$select public.soft_delete_simulated_alarm('12121212-1212-4212-8212-121212121212'::uuid)$$, 'P0001', 'only resolved simulated alarms can be deleted', 'a resolved rule alarm cannot be deleted');
select lives_ok ($$select public.soft_delete_simulated_alarm('dddddddd-dddd-4ddd-8ddd-dddddddddddd')$$, 'an administrator can soft-delete a resolved simulated alarm');
reset role;

select ok (coalesce((select to_jsonb(alarm)->>'source' = 'simulated' and to_jsonb(alarm)->>'deleted_at' is not null and to_jsonb(alarm)->>'deleted_by' = '11111111-1111-4111-8111-111111111111' from public.alarms as alarm where alarm.id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'), false), 'soft deletion retains source, timestamp, and administrator identity for audit');
select ok (coalesce((
  select greenhouse_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid
    and device_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid
    and to_jsonb(alarm)->>'source' = 'simulated'
    and (
      (metric = 'air_temperature' and (
        (severity = 'warning' and actual_value > 32 and actual_value < 36 and threshold_value = 32)
        or (severity = 'critical' and actual_value >= 36 and threshold_value = 36)
      ))
      or (metric = 'soil_moisture' and (
        (severity = 'warning' and actual_value < 35 and threshold_value = 35)
        or (severity = 'critical' and actual_value < 25 and threshold_value = 25)
      ))
    )
  from public.alarms as alarm
  where alarm.id = current_setting('test.generated_simulated_alarm_id', true)::uuid
), false), 'the RPC selects only a demo metric and a threshold-crossing value, associating its matching simulated sensor when available');

set local role anon;
select is ((select count(*)::integer from public.alarms where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'), 0, 'soft-deleted demo alarms are hidden from anonymous reads');
reset role;

select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select lives_ok ($$select public.restore_simulated_alarm('dddddddd-dddd-4ddd-8ddd-dddddddddddd')$$, 'the deleting administrator can restore the alarm within five minutes');
reset role;
select ok (coalesce((select to_jsonb(alarm)->>'deleted_at' is null and to_jsonb(alarm)->>'deleted_by' is null from public.alarms as alarm where alarm.id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'), false), 'restoring clears soft-delete metadata and makes the alarm active');

do $expiry_fixtures$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'alarms' and column_name = 'deleted_at'
  ) then
    execute 'update public.alarms set deleted_at = now() - interval ''5 minutes'', deleted_by = ''11111111-1111-4111-8111-111111111111'' where id = ''13131313-1313-4313-8313-131313131313''';
    execute 'update public.alarms set deleted_at = now() - interval ''5 minutes 1 second'', deleted_by = ''11111111-1111-4111-8111-111111111111'' where id = ''14141414-1414-4414-8414-141414141414''';
    execute 'update public.alarms set deleted_at = now(), deleted_by = ''11111111-1111-4111-8111-111111111111'' where id = ''15151515-1515-4515-8515-151515151515''';
  end if;
end;
$expiry_fixtures$;

select set_config('request.jwt.claims', '{"sub":"55555555-5555-4555-8555-555555555555","role":"authenticated"}', true);
set local role authenticated;
select throws_ok ($$select public.restore_simulated_alarm('15151515-1515-4515-8515-151515151515'::uuid)$$, 'P0001', 'only the administrator who deleted this alarm can restore it', 'a different administrator cannot restore another administrator deletion');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select throws_ok ($$select public.restore_simulated_alarm('14141414-1414-4414-8414-141414141414'::uuid)$$, 'P0001', 'simulated alarm restore period has expired', 'restoration fails after the five-minute window');
reset role;

select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select lives_ok ($$select public.restore_simulated_alarm('13131313-1313-4313-8313-131313131313')$$, 'restoration is still allowed at the exact five-minute boundary');
reset role;

select * from finish ();
rollback;
