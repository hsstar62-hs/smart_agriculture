begin;
select plan (44);

select has_column ('public', 'greenhouses', 'length_m', 'greenhouses store editable greenhouse geometry');
select has_column ('public', 'greenhouses', 'plant_row_spacing_m', 'greenhouses store tomato row spacing');
select has_column ('public', 'greenhouses', 'bed_count', 'greenhouses store editable bed count');
select has_column ('public', 'greenhouses', 'bed_width_m', 'greenhouses store editable bed width');
select has_column ('public', 'greenhouses', 'bed_height_m', 'greenhouses store editable bed height');
select has_column ('public', 'greenhouses', 'rear_aisle_width_m', 'greenhouses store editable rear aisle width');
select has_column ('public', 'greenhouses', 'inter_bed_aisle_width_m', 'greenhouses store editable inter-bed aisle width');
select has_column ('public', 'greenhouses', 'front_vent_reserve_width_m', 'greenhouses store editable front reserve width');
select has_table ('public', 'greenhouse_zones', 'greenhouse zones exist');
select has_table ('public', 'device_placements', 'device placements exist');
select has_table ('public', 'device_sensor_channels', 'sensor channels exist');
select has_column ('public', 'devices', 'actuator_type', 'devices store typed actuators');
select ok (to_regprocedure('public.save_demo_greenhouse_layout(uuid,jsonb)') is not null,
  'atomic demo greenhouse layout RPC exists');

select is ((
  select (to_jsonb (greenhouse) ->> 'total_span_m')::numeric
  from public.greenhouses as greenhouse
  where greenhouse.code = 'YC-TOMATO-01'), 9.0::numeric, 'demo greenhouse total span is 9m');
select is ((
  select (to_jsonb (greenhouse) ->> 'usable_width_m')::numeric
  from public.greenhouses as greenhouse
  where greenhouse.code = 'YC-TOMATO-01'), 8.2::numeric, 'demo greenhouse usable width is 8.2m');
select ok ((
  select (to_jsonb (greenhouse) ->> 'length_m')::numeric
    > 0
  from public.greenhouses as greenhouse
  where greenhouse.code = 'YC-TOMATO-01'), 'demo greenhouse length remains positive after edits');
select is ((
  select concat_ws('|',
    to_jsonb (greenhouse) ->> 'bed_count', to_jsonb (greenhouse) ->> 'bed_width_m',
    to_jsonb (greenhouse) ->> 'bed_height_m', to_jsonb (greenhouse) ->> 'rear_aisle_width_m',
    to_jsonb (greenhouse) ->> 'inter_bed_aisle_width_m',
    to_jsonb (greenhouse) ->> 'front_vent_reserve_width_m')
  from public.greenhouses as greenhouse
  where greenhouse.code = 'YC-TOMATO-01'), '6|0.700|0.150|1.200|0.500|0.300',
  'editable cultivation dimensions match the accepted starting layout');
select is ((
  select count(*)::integer from public.greenhouse_zones as zone
  join public.greenhouses as greenhouse on greenhouse.id = zone.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01' and zone.zone_type = 'bed'),
  6, 'six cultivation beds are modeled');
select is ((
  select count(*)::integer from public.greenhouse_zones as zone
  join public.greenhouses as greenhouse on greenhouse.id = zone.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01' and zone.zone_type = 'workway'),
  5, 'five inter-bed workways are modeled');
select is ((
  select round(sum(zone.width_m), 1) from public.greenhouse_zones as zone
  join public.greenhouses as greenhouse on greenhouse.id = zone.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01'
    and zone.zone_type in ('rear_aisle', 'bed', 'workway', 'vent_reserve')),
  8.2::numeric, 'initial cross-section fits exactly inside usable width');
select is ((
  select count(*)::integer from public.device_placements as placement
  join public.greenhouses as greenhouse on greenhouse.id = placement.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01' and placement.placement_status = 'proposed'),
  31, 'all proposed sensor and actuator assets have explicit placements');
select is ((
  select count(*)::integer from public.devices as device
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01' and device.actuator_type = 'irrigation_valve'),
  6, 'each cultivation bed has a proposed irrigation valve');
select is ((
  select count(*)::integer from public.devices as device
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01' and device.actuator_type = 'circulation_fan'),
  6, 'six circulation fans are proposed along the 80m greenhouse');
select is ((
  select count(*)::integer from public.devices as device
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01' and device.actuator_type = 'water_pump'),
  1, 'one service-area water pump is proposed');
select is ((
  select count(*)::integer from public.devices as device
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01' and device.actuator_type = 'vent_drive'),
  2, 'two front-vent drives are proposed');
select is ((
  select count(*)::integer from public.device_sensor_channels as channel
  join public.devices as device on device.id = channel.device_id
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01' and device.code <> 'SIM-ESP32-01' and channel.metric = 'air_temperature'),
  3, 'three canopy temperature channels are modeled');
select is ((
  select count(*)::integer from public.device_sensor_channels as channel
  join public.devices as device on device.id = channel.device_id
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01' and device.code <> 'SIM-ESP32-01' and channel.metric = 'air_humidity'),
  3, 'three canopy humidity channels are modeled');
select is ((
  select count(*)::integer from public.device_sensor_channels as channel
  join public.devices as device on device.id = channel.device_id
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01' and device.code <> 'SIM-ESP32-01' and channel.metric = 'light_intensity'),
  3, 'three canopy-top light channels are modeled');
select is ((
  select count(*)::integer from public.device_sensor_channels as channel
  join public.devices as device on device.id = channel.device_id
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01' and device.code <> 'SIM-ESP32-01' and channel.metric = 'soil_moisture'),
  24, 'twelve root-zone positions each model shallow and deep moisture channels');
select ok ((
  select count(*) = 12
    and count(*) filter (where placement.x_m in (greenhouse.length_m * 0.25, greenhouse.length_m * 0.75)
      and placement.z_m = 0.15 and zone.zone_type = 'bed'
      and placement.height_reference = 'bed_surface') = 12
  from public.device_placements as placement
  join public.devices as device on device.id = placement.device_id
  join public.greenhouses as greenhouse on greenhouse.id = placement.greenhouse_id
  join public.greenhouse_zones as zone on zone.id = placement.zone_id
  where greenhouse.code = 'YC-TOMATO-01' and device.device_type = 'sensor_node'
    and (device.code like 'SIM-ROOT-%' or device.code = 'STM32-T02')
), 'all 12 root-zone nodes stay inside beds at spaced positions as length changes');
select ok (not exists (
  select 1 from public.device_placements as placement
  join public.greenhouse_zones as zone on zone.id = placement.zone_id
  where placement.zone_id is not null and placement.greenhouse_id <> zone.greenhouse_id),
  'device placements cannot cross greenhouse boundaries');
select ok (coalesce(has_table_privilege('anon', 'public.greenhouse_zones', 'SELECT'), false)
  and not coalesce(has_table_privilege('anon', 'public.greenhouse_zones', 'INSERT'), false)
  and not coalesce(has_table_privilege('authenticated', 'public.device_placements', 'UPDATE'), false),
  'public clients can read but cannot write spatial inventory directly');
select ok (not coalesce(has_function_privilege('anon', to_regprocedure('public.save_demo_greenhouse_layout(uuid,jsonb)'), 'EXECUTE'), false),
  'anon cannot save greenhouse layouts');
select ok (coalesce(has_function_privilege('authenticated', to_regprocedure('public.save_demo_greenhouse_layout(uuid,jsonb)'), 'EXECUTE'), false),
  'authenticated role can invoke the operator-checked layout RPC');
select ok ((
  select count(*) = 3 and bool_and(relrowsecurity)
  from pg_class
  where oid in (
    'public.greenhouse_zones'::regclass,
    'public.device_placements'::regclass,
    'public.device_sensor_channels'::regclass
  )
), 'RLS is enabled on every spatial/device relation');

set local role anon;
select ok ((select count(*) from public.greenhouse_zones where greenhouse_id = (
  select id from public.greenhouses where code = 'YC-TOMATO-01'
)) >= 1 and (select count(*) from public.device_placements) >= 1,
  'anon can read demo space and proposed device placements');
reset role;

insert into private.operator_allowlist (user_id) values ('11111111-1111-4111-8111-111111111111')
on conflict (user_id) do nothing;

create temporary table greenhouse_layout_fixture as
select jsonb_build_object(
  'geometry', jsonb_build_object(
    'total_span_m', greenhouse.total_span_m,
    'usable_width_m', greenhouse.usable_width_m,
    'length_m', greenhouse.length_m,
    'rear_wall_height_m', greenhouse.rear_wall_height_m,
    'front_eave_height_m', greenhouse.front_eave_height_m,
    'ridge_height_m', greenhouse.ridge_height_m,
    'crop_canopy_height_m', greenhouse.crop_canopy_height_m,
    'plant_rows_per_bed', greenhouse.plant_rows_per_bed,
    'plant_row_spacing_m', greenhouse.plant_row_spacing_m,
    'plant_spacing_m', greenhouse.plant_spacing_m,
    'geometry_is_estimate', greenhouse.geometry_is_estimate,
    'bed_count', (to_jsonb (greenhouse) ->> 'bed_count')::integer,
    'bed_width_m', (to_jsonb (greenhouse) ->> 'bed_width_m')::numeric,
    'bed_height_m', (to_jsonb (greenhouse) ->> 'bed_height_m')::numeric,
    'rear_aisle_width_m', (to_jsonb (greenhouse) ->> 'rear_aisle_width_m')::numeric,
    'inter_bed_aisle_width_m', (to_jsonb (greenhouse) ->> 'inter_bed_aisle_width_m')::numeric,
    'front_vent_reserve_width_m', (to_jsonb (greenhouse) ->> 'front_vent_reserve_width_m')::numeric
  ),
  'zones', (
    select jsonb_agg(jsonb_build_object(
      'code', zone.code, 'name', zone.name, 'zone_type', zone.zone_type,
      'x_start_m', zone.x_start_m, 'y_start_m', zone.y_start_m,
      'length_m', zone.length_m, 'width_m', zone.width_m, 'height_m', zone.height_m,
      'display_order', zone.display_order, 'is_estimate', zone.is_estimate
    ) order by zone.display_order)
    from public.greenhouse_zones as zone where zone.greenhouse_id = greenhouse.id
  ),
  'placements', (
    select jsonb_agg(jsonb_build_object(
      'device_id', placement.device_id, 'zone_code', zone.code,
      'x_m', placement.x_m, 'y_m', placement.y_m, 'z_m', placement.z_m,
      'height_reference', placement.height_reference, 'position_source', placement.position_source,
      'placement_status', placement.placement_status, 'location_note', placement.location_note
    ))
    from public.device_placements as placement
    left join public.greenhouse_zones as zone on zone.id = placement.zone_id
    where placement.greenhouse_id = greenhouse.id
  )
) as payload
from public.greenhouses as greenhouse where greenhouse.code = 'YC-TOMATO-01';
grant select on greenhouse_layout_fixture to authenticated;

select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
set local role authenticated;
select throws_ok ($$
  select public.save_demo_greenhouse_layout(
    (select id from public.greenhouses where code = 'YC-TOMATO-01'),
    (select payload from greenhouse_layout_fixture)
  )
$$, '42501', 'operator access required', 'authenticated non-operators cannot save a layout');
reset role;

select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select lives_ok ($$
  select public.save_demo_greenhouse_layout(
    (select id from public.greenhouses where code = 'YC-TOMATO-01'),
    (select payload from greenhouse_layout_fixture)
  )
$$, 'the allowlisted operator can atomically save a valid layout');
select is ((select usable_width_m from public.greenhouses where code = 'YC-TOMATO-01'),
  8.2::numeric, 'the valid save retains the initial usable width');
select throws_ok ($$
  select public.save_demo_greenhouse_layout(
    (select id from public.greenhouses where code = 'YC-TOMATO-01'),
    (select jsonb_set(payload, '{geometry,usable_width_m}', to_jsonb(8.1::numeric))
      from greenhouse_layout_fixture)
  )
$$, '22023', 'greenhouse or cultivation dimensions are invalid',
  'the operator cannot save a width that no longer fits the cultivation dimensions');
select is ((select usable_width_m from public.greenhouses where code = 'YC-TOMATO-01'),
  8.2::numeric, 'a rejected layout leaves the previous greenhouse geometry unchanged');
select lives_ok ($$
  select public.save_demo_greenhouse_layout(
    (select id from public.greenhouses where code = 'YC-TOMATO-01'),
    (
      select jsonb_set(
        jsonb_set(payload, '{geometry,usable_width_m}', to_jsonb(8.200000000000001::numeric)),
        '{zones}',
        (
          select jsonb_agg(
            case when value ->> 'code' = 'WORKWAY-02'
              then jsonb_set(value, '{y_start_m}', to_jsonb(3.0999999999999996::numeric))
              else value end
            order by ordinal
          )
          from jsonb_array_elements(payload -> 'zones') with ordinality as zones(value, ordinal)
        )
      )
      from greenhouse_layout_fixture
    )
  )
$$, 'small decimal serialization differences in section boundaries do not reject a valid save');
reset role;

select throws_ok ($$
  insert into public.devices (greenhouse_id, code, name, device_type, protocol, hardware_model, actuator_type)
  select id, 'TEST-INVALID-ACTUATOR', 'Invalid Actuator', 'sensor_node', 'zigbee', 'test', 'water_pump'
  from public.greenhouses where code = 'YC-TOMATO-01'
$$, '23514', null, 'sensor nodes cannot carry actuator types');
select throws_ok ($$
  insert into public.devices (greenhouse_id, code, name, device_type, protocol, hardware_model, actuator_type)
  select id, 'TEST-INVALID-ACTUATOR-TYPE', 'Invalid Actuator Type', 'actuator', 'zigbee', 'test', 'sprayer'
  from public.greenhouses where code = 'YC-TOMATO-01'
$$, '23514', null, 'actuators accept only supported actuator types');

select * from finish ();
rollback;
