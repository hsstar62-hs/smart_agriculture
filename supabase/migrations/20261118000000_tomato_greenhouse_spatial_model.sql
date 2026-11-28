alter table public.greenhouses
  add column if not exists total_span_m numeric(8, 3) not null default 9.0,
  add column if not exists usable_width_m numeric(8, 3) not null default 8.2,
  add column if not exists length_m numeric(8, 3) not null default 80.0,
  add column if not exists rear_wall_height_m numeric(8, 3) not null default 3.0,
  add column if not exists front_eave_height_m numeric(8, 3) not null default 1.5,
  add column if not exists ridge_height_m numeric(8, 3) not null default 5.3,
  add column if not exists crop_canopy_height_m numeric(8, 3) not null default 1.8,
  add column if not exists plant_rows_per_bed integer not null default 2,
  add column if not exists plant_row_spacing_m numeric(8, 3) not null default 0.4,
  add column if not exists plant_spacing_m numeric(8, 3) not null default 0.3,
  add column if not exists geometry_is_estimate boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();

alter table public.greenhouses
  add constraint greenhouses_spatial_dimensions_valid check (
    total_span_m > 0 and usable_width_m > 0 and usable_width_m <= total_span_m
    and length_m > 0 and rear_wall_height_m > 0 and front_eave_height_m > 0
    and ridge_height_m >= greatest(rear_wall_height_m, front_eave_height_m)
    and crop_canopy_height_m > 0 and crop_canopy_height_m < ridge_height_m
    and plant_rows_per_bed between 1 and 8 and plant_row_spacing_m > 0 and plant_spacing_m > 0
  );

alter table public.greenhouses
  alter column area_m2 set default 656.0;

update public.greenhouses
set total_span_m = 9.0,
    usable_width_m = 8.2,
    length_m = 80.0,
    rear_wall_height_m = 3.0,
    front_eave_height_m = 1.5,
    ridge_height_m = 5.3,
    crop_canopy_height_m = 1.8,
    plant_rows_per_bed = 2,
    plant_row_spacing_m = 0.4,
    plant_spacing_m = 0.3,
    geometry_is_estimate = true,
    area_m2 = 656.0,
    updated_at = now()
where code = 'YC-TOMATO-01';

alter table public.devices
  drop constraint if exists devices_type_valid;

alter table public.devices
  add constraint devices_type_valid check (device_type in ('gateway', 'sensor_node', 'actuator'));

alter table public.devices
  add column if not exists actuator_type text;

alter table public.devices
  add constraint devices_actuator_type_valid check (
    (device_type = 'actuator' and actuator_type in ('irrigation_valve', 'water_pump', 'vent_drive', 'circulation_fan'))
    or (device_type <> 'actuator' and actuator_type is null)
  );

create table if not exists public.greenhouse_zones (
  id uuid primary key default gen_random_uuid(),
  greenhouse_id uuid not null references public.greenhouses(id) on delete cascade,
  code text not null,
  name text not null,
  zone_type text not null,
  x_start_m numeric(8, 3) not null default 0,
  y_start_m numeric(8, 3) not null,
  length_m numeric(8, 3) not null,
  width_m numeric(8, 3) not null,
  height_m numeric(8, 3) not null,
  display_order integer not null,
  is_estimate boolean not null default true,
  created_at timestamptz not null default now(),
  constraint greenhouse_zones_code_unique unique (greenhouse_id, code),
  constraint greenhouse_zones_id_greenhouse_unique unique (id, greenhouse_id),
  constraint greenhouse_zones_type_valid check (
    zone_type in ('rear_aisle', 'bed', 'workway', 'vent_reserve', 'service_area')
  ),
  constraint greenhouse_zones_dimensions_valid check (
    x_start_m >= 0 and y_start_m >= 0 and length_m > 0 and width_m > 0 and height_m > 0
  )
);

alter table public.devices
  add constraint devices_id_greenhouse_unique unique (id, greenhouse_id);

create table if not exists public.device_placements (
  device_id uuid primary key,
  greenhouse_id uuid not null,
  zone_id uuid,
  x_m numeric(8, 3),
  y_m numeric(8, 3),
  z_m numeric(8, 3),
  height_reference text not null,
  position_source text not null default 'auto',
  placement_status text not null default 'proposed',
  location_note text not null default '',
  updated_at timestamptz not null default now(),
  constraint device_placements_device_greenhouse_fk foreign key (device_id, greenhouse_id)
    references public.devices(id, greenhouse_id) on delete cascade,
  constraint device_placements_zone_greenhouse_fk foreign key (zone_id, greenhouse_id)
    references public.greenhouse_zones(id, greenhouse_id) on delete restrict,
  constraint device_placements_height_reference_valid check (
    height_reference in ('ground', 'bed_surface', 'canopy', 'structure')
  ),
  constraint device_placements_position_source_valid check (position_source in ('auto', 'manual')),
  constraint device_placements_status_valid check (
    placement_status in ('unplaced', 'proposed', 'simulated', 'field_confirmed')
  ),
  constraint device_placements_coordinates_valid check (
    (placement_status = 'unplaced' and zone_id is null and x_m is null and y_m is null and z_m is null)
    or (placement_status <> 'unplaced' and zone_id is not null and x_m is not null and y_m is not null and z_m is not null)
  )
);

create table if not exists public.device_sensor_channels (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices(id) on delete cascade,
  channel_code text not null,
  metric text not null,
  unit text not null,
  offset_x_m numeric(8, 3) not null default 0,
  offset_y_m numeric(8, 3) not null default 0,
  offset_z_m numeric(8, 3) not null default 0,
  height_reference text not null,
  created_at timestamptz not null default now(),
  constraint device_sensor_channels_code_unique unique (device_id, channel_code),
  constraint device_sensor_channels_height_reference_valid check (
    height_reference in ('canopy_air', 'canopy_top', 'root_depth')
  ),
  constraint device_sensor_channels_metric_unit_valid check (
    (metric = 'air_temperature' and unit = '°C' and height_reference = 'canopy_air')
    or (metric = 'air_humidity' and unit = '%' and height_reference = 'canopy_air')
    or (metric = 'light_intensity' and unit = 'lx' and height_reference = 'canopy_top')
    or (metric = 'soil_moisture' and unit = '%' and height_reference = 'root_depth')
  )
);

create index if not exists greenhouse_zones_greenhouse_order_idx
  on public.greenhouse_zones (greenhouse_id, display_order);

create index if not exists device_placements_greenhouse_zone_idx
  on public.device_placements (greenhouse_id, zone_id);

create index if not exists device_sensor_channels_device_metric_idx
  on public.device_sensor_channels (device_id, metric);

alter table public.greenhouse_zones enable row level security;
alter table public.device_placements enable row level security;
alter table public.device_sensor_channels enable row level security;

revoke all privileges on table public.greenhouse_zones from public, anon, authenticated;
revoke all privileges on table public.device_placements from public, anon, authenticated;
revoke all privileges on table public.device_sensor_channels from public, anon, authenticated;
grant select on table public.greenhouse_zones to anon, authenticated;
grant select on table public.device_placements to anon, authenticated;
grant select on table public.device_sensor_channels to anon, authenticated;

create policy demo_read_greenhouse_zones on public.greenhouse_zones
  for select to anon, authenticated
  using (exists (
    select 1 from public.greenhouses as greenhouse
    where greenhouse.id = greenhouse_zones.greenhouse_id and greenhouse.is_demo
  ));

create policy operator_read_greenhouse_zones on public.greenhouse_zones
  for select to authenticated using (private.is_operator());

create policy demo_read_device_placements on public.device_placements
  for select to anon, authenticated
  using (exists (
    select 1 from public.greenhouses as greenhouse
    where greenhouse.id = device_placements.greenhouse_id and greenhouse.is_demo
  ));

create policy operator_read_device_placements on public.device_placements
  for select to authenticated using (private.is_operator());

create policy demo_read_device_sensor_channels on public.device_sensor_channels
  for select to anon, authenticated
  using (exists (
    select 1
    from public.devices as device
    join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
    where device.id = device_sensor_channels.device_id and greenhouse.is_demo
  ));

create policy operator_read_device_sensor_channels on public.device_sensor_channels
  for select to authenticated using (private.is_operator());

create or replace function private.validate_device_placement()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $function$
declare
  zone public.greenhouse_zones%rowtype;
begin
  if new.placement_status = 'unplaced' then
    return new;
  end if;

  select * into zone from public.greenhouse_zones where id = new.zone_id and greenhouse_id = new.greenhouse_id;
  if not found
    or new.x_m < zone.x_start_m or new.x_m > zone.x_start_m + zone.length_m
    or new.y_m < zone.y_start_m or new.y_m > zone.y_start_m + zone.width_m
    or new.z_m < 0 or new.z_m > zone.height_m then
    raise exception using errcode = '23514', message = 'device placement must remain inside its zone';
  end if;
  return new;
end;
$function$;

create trigger device_placements_inside_zone
  before insert or update on public.device_placements
  for each row execute function private.validate_device_placement();

create or replace function public.save_demo_greenhouse_layout(p_greenhouse_id uuid, p_layout jsonb)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  geometry jsonb;
  zone jsonb;
  placement jsonb;
  greenhouse public.greenhouses%rowtype;
  saved_zone_id uuid;
  zone_codes text[] := array[]::text[];
  submitted_device_ids uuid[] := array[]::uuid[];
  submitted_zone_count integer;
  submitted_placement_count integer;
  functional_width numeric;
  functional_zone_count integer;
  expected_geometry_keys constant text[] := array[
    'total_span_m', 'usable_width_m', 'length_m', 'rear_wall_height_m',
    'front_eave_height_m', 'ridge_height_m', 'crop_canopy_height_m',
    'plant_rows_per_bed', 'plant_row_spacing_m', 'plant_spacing_m', 'geometry_is_estimate'
  ];
begin
  if auth.uid() is null or not private.is_operator() then
    raise exception using errcode = '42501', message = 'operator access required';
  end if;
  if jsonb_typeof(p_layout) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_layout)) <> 3
    or not (p_layout ?& array['geometry', 'zones', 'placements'])
    or jsonb_typeof(p_layout -> 'geometry') is distinct from 'object'
    or jsonb_typeof(p_layout -> 'zones') is distinct from 'array'
    or jsonb_typeof(p_layout -> 'placements') is distinct from 'array' then
    raise exception using errcode = '22023', message = 'layout envelope is invalid';
  end if;

  geometry := p_layout -> 'geometry';
  if (select count(*) from jsonb_object_keys(geometry)) <> cardinality(expected_geometry_keys)
    or not (geometry ?& expected_geometry_keys) then
    raise exception using errcode = '22023', message = 'geometry fields are invalid';
  end if;
  if (select count(*) from jsonb_each(geometry) as item(key, value)
      where jsonb_typeof(item.value) not in ('number', 'boolean')) <> 0 then
    raise exception using errcode = '22023', message = 'geometry values must be numeric or boolean';
  end if;

  select * into greenhouse from public.greenhouses
  where id = p_greenhouse_id and is_demo for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'demo greenhouse not found';
  end if;

  if (geometry ->> 'total_span_m')::numeric <= 0
    or (geometry ->> 'usable_width_m')::numeric <= 0
    or (geometry ->> 'usable_width_m')::numeric > (geometry ->> 'total_span_m')::numeric
    or (geometry ->> 'length_m')::numeric <= 0
    or (geometry ->> 'rear_wall_height_m')::numeric <= 0
    or (geometry ->> 'front_eave_height_m')::numeric <= 0
    or (geometry ->> 'ridge_height_m')::numeric < greatest(
      (geometry ->> 'rear_wall_height_m')::numeric,
      (geometry ->> 'front_eave_height_m')::numeric
    )
    or (geometry ->> 'crop_canopy_height_m')::numeric <= 0
    or (geometry ->> 'crop_canopy_height_m')::numeric >= (geometry ->> 'ridge_height_m')::numeric
    or (geometry ->> 'plant_rows_per_bed')::integer not between 1 and 8
    or (geometry ->> 'plant_row_spacing_m')::numeric <= 0
    or (geometry ->> 'plant_spacing_m')::numeric <= 0
    or (geometry ->> 'geometry_is_estimate')::boolean is distinct from true then
    raise exception using errcode = '22023', message = 'greenhouse geometry is invalid';
  end if;

  submitted_zone_count := jsonb_array_length(p_layout -> 'zones');
  submitted_placement_count := jsonb_array_length(p_layout -> 'placements');
  if submitted_zone_count < 1 or submitted_zone_count > 100
    or submitted_placement_count <> (select count(*) from public.devices where greenhouse_id = p_greenhouse_id) then
    raise exception using errcode = '22023', message = 'zone or placement count is invalid';
  end if;

  for zone in select value from jsonb_array_elements(p_layout -> 'zones') loop
    if jsonb_typeof(zone) is distinct from 'object'
      or not (zone ?& array['code', 'name', 'zone_type', 'x_start_m', 'y_start_m', 'length_m', 'width_m', 'height_m', 'display_order', 'is_estimate'])
      or (zone ->> 'code') is null or (zone ->> 'code') = any(zone_codes)
      or zone ->> 'zone_type' not in ('rear_aisle', 'bed', 'workway', 'vent_reserve', 'service_area')
      or (zone ->> 'x_start_m')::numeric < 0 or (zone ->> 'y_start_m')::numeric < 0
      or (zone ->> 'length_m')::numeric <= 0 or (zone ->> 'width_m')::numeric <= 0
      or (zone ->> 'height_m')::numeric <= 0
      or (zone ->> 'x_start_m')::numeric + (zone ->> 'length_m')::numeric > (geometry ->> 'length_m')::numeric
      or (zone ->> 'y_start_m')::numeric + (zone ->> 'width_m')::numeric > (geometry ->> 'usable_width_m')::numeric
      or (zone ->> 'height_m')::numeric > (geometry ->> 'ridge_height_m')::numeric
      or (zone ->> 'is_estimate')::boolean is distinct from true then
      raise exception using errcode = '22023', message = 'greenhouse zone is invalid';
    end if;
    zone_codes := array_append(zone_codes, zone ->> 'code');
  end loop;

  select coalesce(sum((value ->> 'width_m')::numeric), 0), count(*)::integer
    into functional_width, functional_zone_count
    from jsonb_array_elements(p_layout -> 'zones') as item(value)
    where value ->> 'zone_type' in ('rear_aisle', 'bed', 'workway', 'vent_reserve');
  if functional_width <> (geometry ->> 'usable_width_m')::numeric
    or functional_zone_count = 0
    or exists (
      select 1 from (
        select (value ->> 'y_start_m')::numeric as y_start,
          (value ->> 'width_m')::numeric as width,
          lag((value ->> 'y_start_m')::numeric + (value ->> 'width_m')::numeric)
            over (order by (value ->> 'y_start_m')::numeric) as previous_end
        from jsonb_array_elements(p_layout -> 'zones') as item(value)
        where value ->> 'zone_type' in ('rear_aisle', 'bed', 'workway', 'vent_reserve')
      ) as ordered_zones
      where (previous_end is null and y_start <> 0)
        or (previous_end is not null and previous_end <> y_start)
    ) then
    raise exception using errcode = '22023', message = 'functional zones must fill usable width without gaps or overlap';
  end if;

  update public.greenhouses set
    total_span_m = (geometry ->> 'total_span_m')::numeric,
    usable_width_m = (geometry ->> 'usable_width_m')::numeric,
    length_m = (geometry ->> 'length_m')::numeric,
    rear_wall_height_m = (geometry ->> 'rear_wall_height_m')::numeric,
    front_eave_height_m = (geometry ->> 'front_eave_height_m')::numeric,
    ridge_height_m = (geometry ->> 'ridge_height_m')::numeric,
    crop_canopy_height_m = (geometry ->> 'crop_canopy_height_m')::numeric,
    plant_rows_per_bed = (geometry ->> 'plant_rows_per_bed')::integer,
    plant_row_spacing_m = (geometry ->> 'plant_row_spacing_m')::numeric,
    plant_spacing_m = (geometry ->> 'plant_spacing_m')::numeric,
    geometry_is_estimate = (geometry ->> 'geometry_is_estimate')::boolean,
    area_m2 = (geometry ->> 'usable_width_m')::numeric * (geometry ->> 'length_m')::numeric,
    updated_at = now()
  where id = p_greenhouse_id;

  for zone in select value from jsonb_array_elements(p_layout -> 'zones') loop
    insert into public.greenhouse_zones (
      greenhouse_id, code, name, zone_type, x_start_m, y_start_m,
      length_m, width_m, height_m, display_order, is_estimate
    ) values (
      p_greenhouse_id, zone ->> 'code', zone ->> 'name', zone ->> 'zone_type',
      (zone ->> 'x_start_m')::numeric, (zone ->> 'y_start_m')::numeric,
      (zone ->> 'length_m')::numeric, (zone ->> 'width_m')::numeric,
      (zone ->> 'height_m')::numeric, (zone ->> 'display_order')::integer,
      (zone ->> 'is_estimate')::boolean
    ) on conflict (greenhouse_id, code) do update set
      name = excluded.name, zone_type = excluded.zone_type,
      x_start_m = excluded.x_start_m, y_start_m = excluded.y_start_m,
      length_m = excluded.length_m, width_m = excluded.width_m,
      height_m = excluded.height_m, display_order = excluded.display_order,
      is_estimate = excluded.is_estimate;
  end loop;

  for placement in select value from jsonb_array_elements(p_layout -> 'placements') loop
    if jsonb_typeof(placement) is distinct from 'object'
      or not (placement ?& array['device_id', 'zone_code', 'x_m', 'y_m', 'z_m', 'height_reference', 'position_source', 'placement_status', 'location_note']) then
      raise exception using errcode = '22023', message = 'device placement fields are invalid';
    end if;
    if (placement ->> 'device_id')::uuid = any(submitted_device_ids)
      or not exists (select 1 from public.devices as device
        where device.id = (placement ->> 'device_id')::uuid and device.greenhouse_id = p_greenhouse_id) then
      raise exception using errcode = '22023', message = 'device placement reference is invalid';
    end if;
    submitted_device_ids := array_append(submitted_device_ids, (placement ->> 'device_id')::uuid);
    saved_zone_id := null;
    if placement ->> 'placement_status' <> 'unplaced' then
      select id into saved_zone_id from public.greenhouse_zones
      where greenhouse_id = p_greenhouse_id and code = placement ->> 'zone_code';
      if saved_zone_id is null then
        raise exception using errcode = '22023', message = 'placement zone does not exist';
      end if;
    end if;
  end loop;

  if cardinality(submitted_device_ids) <> submitted_placement_count
    or exists (select 1 from public.devices as device
      where device.greenhouse_id = p_greenhouse_id and not (device.id = any(submitted_device_ids))) then
    raise exception using errcode = '22023', message = 'every greenhouse device must have one placement record';
  end if;

  for placement in select value from jsonb_array_elements(p_layout -> 'placements') loop
    saved_zone_id := null;
    if placement ->> 'placement_status' <> 'unplaced' then
      select id into saved_zone_id from public.greenhouse_zones
      where greenhouse_id = p_greenhouse_id and code = placement ->> 'zone_code';
    end if;
    insert into public.device_placements (
      device_id, greenhouse_id, zone_id, x_m, y_m, z_m,
      height_reference, position_source, placement_status, location_note, updated_at
    ) values (
      (placement ->> 'device_id')::uuid, p_greenhouse_id, saved_zone_id,
      nullif(placement ->> 'x_m', '')::numeric,
      nullif(placement ->> 'y_m', '')::numeric,
      nullif(placement ->> 'z_m', '')::numeric,
      placement ->> 'height_reference', placement ->> 'position_source',
      placement ->> 'placement_status', coalesce(placement ->> 'location_note', ''), now()
    ) on conflict (device_id) do update set
      greenhouse_id = excluded.greenhouse_id, zone_id = excluded.zone_id,
      x_m = excluded.x_m, y_m = excluded.y_m, z_m = excluded.z_m,
      height_reference = excluded.height_reference, position_source = excluded.position_source,
      placement_status = excluded.placement_status, location_note = excluded.location_note,
      updated_at = excluded.updated_at;
  end loop;

  if exists (select 1 from public.greenhouse_zones as existing
    where existing.greenhouse_id = p_greenhouse_id and not (existing.code = any(zone_codes))) then
    if exists (select 1 from public.device_placements as placement
      join public.greenhouse_zones as zone on zone.id = placement.zone_id
      where placement.greenhouse_id = p_greenhouse_id and not (zone.code = any(zone_codes))) then
      raise exception using errcode = '22023', message = 'a device remains assigned to a removed zone';
    end if;
    delete from public.greenhouse_zones as existing
      where existing.greenhouse_id = p_greenhouse_id and not (existing.code = any(zone_codes));
  end if;
end;
$function$;

revoke all on function public.save_demo_greenhouse_layout(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_demo_greenhouse_layout(uuid, jsonb) to authenticated;

-- The initial proposal is stored as inventory/layout data; scenario readings and states stay in memory.
with demo as (
  select id as greenhouse_id from public.greenhouses where code = 'YC-TOMATO-01'
), section_values as (
  select 'REAR-AISLE'::text as code, '后墙主通道'::text as name, 'rear_aisle'::text as zone_type,
    0::numeric as x_start_m, 0::numeric as y_start_m, 80::numeric as length_m, 1.2::numeric as width_m, 1 as display_order
  union all
  select format('BED-%s', lpad(bed_no::text, 2, '0')), format('栽培垄 %s', bed_no), 'bed', 0,
    1.2 + (bed_no - 1) * 1.2, 80, 0.7, 10 + (bed_no - 1) * 2
  from generate_series(1, 6) as bed(bed_no)
  union all
  select format('WORKWAY-%s', lpad(aisle_no::text, 2, '0')), format('垄间作业道 %s', aisle_no), 'workway', 0,
    1.9 + (aisle_no - 1) * 1.2, 80, 0.5, 11 + (aisle_no - 1) * 2
  from generate_series(1, 5) as aisle(aisle_no)
  union all
  select 'FRONT-VENT-RESERVE', '前端放风预留区', 'vent_reserve', 0, 7.9, 80, 0.3, 30
  union all
  select 'SERVICE-AREA', '设备服务区（与后墙通道重叠）', 'service_area', 0, 0, 4, 1.2, 0
)
insert into public.greenhouse_zones (
  greenhouse_id, code, name, zone_type, x_start_m, y_start_m,
  length_m, width_m, height_m, display_order, is_estimate
)
select demo.greenhouse_id, section_values.code, section_values.name, section_values.zone_type,
  section_values.x_start_m, section_values.y_start_m, section_values.length_m,
  section_values.width_m, 5.3, section_values.display_order, true
from demo cross join section_values
on conflict (greenhouse_id, code) do update set
  name = excluded.name, zone_type = excluded.zone_type,
  x_start_m = excluded.x_start_m, y_start_m = excluded.y_start_m,
  length_m = excluded.length_m, width_m = excluded.width_m,
  height_m = excluded.height_m, display_order = excluded.display_order,
  is_estimate = excluded.is_estimate;

with demo as (
  select greenhouse.id as greenhouse_id, gateway.id as gateway_id
  from public.greenhouses as greenhouse
  join public.devices as gateway on gateway.greenhouse_id = greenhouse.id and gateway.code = 'GW-01'
  where greenhouse.code = 'YC-TOMATO-01'
), sensor_values as (
  select 'SIM-AIR-E'::text as code, '东侧冠层环境模拟节点'::text as name, 'sensor_node'::text as device_type,
    null::text as actuator_type, '模拟档案（未选型、未接入硬件）'::text as hardware_model, -64::smallint as signal_dbm
  union all
  select case when bed_no = 1 and side = 'W' then 'STM32-T02'
    else format('SIM-ROOT-B%s-%s', lpad(bed_no::text, 2, '0'), side) end,
    format('栽培垄 %s 根区%s点模拟节点', bed_no, case side when 'W' then '西' else '东' end),
    'sensor_node', null, '模拟档案（未选型、未接入硬件）', -60::smallint
  from generate_series(1, 6) as bed(bed_no)
  cross join (values ('W'::text), ('E'::text)) as position(side)
), actuator_values as (
  select format('SIM-VALVE-B%s', lpad(bed_no::text, 2, '0')) as code,
    format('栽培垄 %s 灌溉阀模拟设备', bed_no) as name, 'irrigation_valve'::text as actuator_type
  from generate_series(1, 6) as bed(bed_no)
  union all select 'SIM-PUMP-01', '灌溉水泵模拟设备', 'water_pump'
  union all select 'SIM-VENT-W', '西侧放风驱动模拟设备', 'vent_drive'
  union all select 'SIM-VENT-E', '东侧放风驱动模拟设备', 'vent_drive'
  union all select format('SIM-FAN-%s', lpad(fan_no::text, 2, '0')),
    format('循环风机 %s 模拟设备', fan_no), 'circulation_fan'
  from generate_series(1, 6) as fan(fan_no)
)
insert into public.devices (
  greenhouse_id, code, name, device_type, actuator_type, protocol,
  hardware_model, gateway_id, status, signal_strength_dbm, last_seen_at
)
select demo.greenhouse_id, sensor_values.code, sensor_values.name, sensor_values.device_type,
  sensor_values.actuator_type, 'zigbee', sensor_values.hardware_model,
  demo.gateway_id, 'maintenance', sensor_values.signal_dbm, null
from demo cross join sensor_values
on conflict (code) do update set
  greenhouse_id = excluded.greenhouse_id, name = excluded.name,
  device_type = excluded.device_type, actuator_type = excluded.actuator_type,
  protocol = excluded.protocol, hardware_model = excluded.hardware_model,
  gateway_id = excluded.gateway_id, status = excluded.status,
  signal_strength_dbm = excluded.signal_strength_dbm, last_seen_at = excluded.last_seen_at;

with demo as (
  select greenhouse.id as greenhouse_id, gateway.id as gateway_id
  from public.greenhouses as greenhouse
  join public.devices as gateway on gateway.greenhouse_id = greenhouse.id and gateway.code = 'GW-01'
  where greenhouse.code = 'YC-TOMATO-01'
), actuator_values as (
  select format('SIM-VALVE-B%s', lpad(bed_no::text, 2, '0')) as code,
    format('栽培垄 %s 灌溉阀模拟设备', bed_no) as name, 'irrigation_valve'::text as actuator_type
  from generate_series(1, 6) as bed(bed_no)
  union all select 'SIM-PUMP-01', '灌溉水泵模拟设备', 'water_pump'
  union all select 'SIM-VENT-W', '西侧放风驱动模拟设备', 'vent_drive'
  union all select 'SIM-VENT-E', '东侧放风驱动模拟设备', 'vent_drive'
  union all select format('SIM-FAN-%s', lpad(fan_no::text, 2, '0')),
    format('循环风机 %s 模拟设备', fan_no), 'circulation_fan'
  from generate_series(1, 6) as fan(fan_no)
)
insert into public.devices (
  greenhouse_id, code, name, device_type, actuator_type, protocol,
  hardware_model, gateway_id, status, signal_strength_dbm, last_seen_at
)
select demo.greenhouse_id, actuator_values.code, actuator_values.name, 'actuator',
  actuator_values.actuator_type, 'zigbee', '模拟档案（未选型、未接入硬件）',
  demo.gateway_id, 'maintenance', -65, null
from demo cross join actuator_values
on conflict (code) do update set
  greenhouse_id = excluded.greenhouse_id, name = excluded.name,
  device_type = excluded.device_type, actuator_type = excluded.actuator_type,
  protocol = excluded.protocol, hardware_model = excluded.hardware_model,
  gateway_id = excluded.gateway_id, status = excluded.status,
  signal_strength_dbm = excluded.signal_strength_dbm, last_seen_at = excluded.last_seen_at;

with sensor_value as (
  select 'STM32-T01'::text as code, 'WEST'::text as section
  union all select 'STM32-T03', 'MIDDLE'
  union all select 'SIM-AIR-E', 'EAST'
  union all
  select case when bed_no = 1 and side = 'W' then 'STM32-T02'
    else format('SIM-ROOT-B%s-%s', lpad(bed_no::text, 2, '0'), side) end,
    format('BED-%s', lpad(bed_no::text, 2, '0'))
  from generate_series(1, 6) as bed(bed_no)
  cross join (values ('W'::text), ('E'::text)) as position(side)
), channel_values as (
  select sensor_value.code, channel.channel_code, channel.metric, channel.unit,
    channel.offset_z_m, channel.height_reference
  from sensor_value
  cross join lateral (
    values ('air-temperature', 'air_temperature', '°C', 0::numeric, 'canopy_air'),
      ('air-humidity', 'air_humidity', '%', 0::numeric, 'canopy_air'),
      ('canopy-light', 'light_intensity', 'lx', 0::numeric, 'canopy_top')
  ) as channel(channel_code, metric, unit, offset_z_m, height_reference)
  where sensor_value.section in ('WEST', 'MIDDLE', 'EAST')
  union all
  select sensor_value.code, channel.channel_code, channel.metric, channel.unit,
    channel.offset_z_m, channel.height_reference
  from sensor_value
  cross join lateral (
    values ('root-shallow', 'soil_moisture', '%', -0.05::numeric, 'root_depth'),
      ('root-deep', 'soil_moisture', '%', -0.15::numeric, 'root_depth')
  ) as channel(channel_code, metric, unit, offset_z_m, height_reference)
  where sensor_value.section like 'BED-%'
)
insert into public.device_sensor_channels (
  device_id, channel_code, metric, unit, offset_z_m, height_reference
)
select device.id, channel_values.channel_code, channel_values.metric, channel_values.unit,
  channel_values.offset_z_m, channel_values.height_reference
from channel_values join public.devices as device on device.code = channel_values.code
on conflict (device_id, channel_code) do update set
  metric = excluded.metric, unit = excluded.unit, offset_z_m = excluded.offset_z_m,
  height_reference = excluded.height_reference;

with demo as (
  select greenhouse.id as greenhouse_id from public.greenhouses as greenhouse where greenhouse.code = 'YC-TOMATO-01'
), placement_values as (
  select 'GW-01'::text as device_code, 'SERVICE-AREA'::text as zone_code,
    0.5::numeric as x_m, 0.6::numeric as y_m, 1.2::numeric as z_m,
    'structure'::text as height_reference, '建议点位：后墙服务区；现场确认前无真实网关。'::text as location_note
  union all select 'STM32-T01', 'BED-01', 13, 1.55, 1.8, 'canopy', '建议点位：西段冠层，避直晒并设置辐射/通风防护。'
  union all select 'STM32-T03', 'BED-03', 40, 3.95, 1.8, 'canopy', '建议点位：中段冠层，避开风机、加温器和风口。'
  union all select 'SIM-AIR-E', 'BED-06', 67, 7.55, 1.8, 'canopy', '建议点位：东段冠层，避直晒并设置辐射/通风防护。'
  union all
  select case when bed_no = 1 and side = 'W' then 'STM32-T02'
      else format('SIM-ROOT-B%s-%s', lpad(bed_no::text, 2, '0'), side) end,
    format('BED-%s', lpad(bed_no::text, 2, '0')),
    case side when 'W' then 20 else 60 end,
    1.55 + (bed_no - 1) * 1.2, 0.15, 'bed_surface',
    '建议点位：对应垄内根区；双深度通道约位于垄面下 5cm 和 15cm，现场按根系/土壤调整。'
  from generate_series(1, 6) as bed(bed_no)
  cross join (values ('W'::text), ('E'::text)) as position(side)
  union all
  select format('SIM-VALVE-B%s', lpad(bed_no::text, 2, '0')), format('BED-%s', lpad(bed_no::text, 2, '0')),
    1.0, 1.55 + (bed_no - 1) * 1.2, 0.2, 'bed_surface',
    '建议点位：垄首灌溉阀；模拟设备，未接入执行回路。'
  from generate_series(1, 6) as bed(bed_no)
  union all select 'SIM-PUMP-01', 'SERVICE-AREA', 1.5, 0.6, 0.4, 'ground', '建议点位：后墙服务区；供水系统待现场确认。'
  union all select 'SIM-VENT-W', 'FRONT-VENT-RESERVE', 20, 8.05, 1.5, 'structure', '估算点位：前沿放风驱动，结构与型号待现场确认。'
  union all select 'SIM-VENT-E', 'FRONT-VENT-RESERVE', 60, 8.05, 1.5, 'structure', '估算点位：前沿放风驱动，结构与型号待现场确认。'
  union all
  select format('SIM-FAN-%s', lpad(fan_no::text, 2, '0')),
    format('BED-%s', lpad(((fan_no - 1) % 6 + 1)::integer::text, 2, '0')),
    8 + (fan_no - 1) * 12, 1.55 + (((fan_no - 1) % 6) * 1.2), 3.2, 'structure',
    '估算点位：沿棚长分布的循环风机，高度/方向需现场验证。'
  from generate_series(1, 6) as fan(fan_no)
)
insert into public.device_placements (
  device_id, greenhouse_id, zone_id, x_m, y_m, z_m,
  height_reference, position_source, placement_status, location_note
)
select device.id, demo.greenhouse_id, zone.id, placement_values.x_m, placement_values.y_m,
  placement_values.z_m, placement_values.height_reference, 'auto', 'proposed', placement_values.location_note
from demo cross join placement_values
join public.devices as device on device.greenhouse_id = demo.greenhouse_id and device.code = placement_values.device_code
join public.greenhouse_zones as zone on zone.greenhouse_id = demo.greenhouse_id and zone.code = placement_values.zone_code
on conflict (device_id) do update set
  greenhouse_id = excluded.greenhouse_id, zone_id = excluded.zone_id,
  x_m = excluded.x_m, y_m = excluded.y_m, z_m = excluded.z_m,
  height_reference = excluded.height_reference, position_source = excluded.position_source,
  placement_status = excluded.placement_status, location_note = excluded.location_note,
  updated_at = now();

update public.device_sensor_channels as channel
set offset_x_m = 0, offset_y_m = 0
from public.devices as device
where channel.device_id = device.id and device.code like 'SIM-ROOT-%';

update public.devices
set status = 'maintenance', last_seen_at = null,
    hardware_model = '模拟档案（未选型、未接入硬件）'
where code in ('STM32-T01', 'STM32-T02', 'STM32-T03')
  and greenhouse_id = (select id from public.greenhouses where code = 'YC-TOMATO-01');
