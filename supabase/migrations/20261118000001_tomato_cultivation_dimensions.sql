alter table public.greenhouses
  add column if not exists bed_count integer not null default 6,
  add column if not exists bed_width_m numeric(8, 3) not null default 0.7,
  add column if not exists bed_height_m numeric(8, 3) not null default 0.15,
  add column if not exists rear_aisle_width_m numeric(8, 3) not null default 1.2,
  add column if not exists inter_bed_aisle_width_m numeric(8, 3) not null default 0.5,
  add column if not exists front_vent_reserve_width_m numeric(8, 3) not null default 0.3;

alter table public.greenhouses
  add constraint greenhouses_cultivation_dimensions_valid check (
    bed_count between 1 and 20
    and bed_width_m > 0 and bed_height_m > 0 and bed_height_m < 1
    and rear_aisle_width_m > 0 and inter_bed_aisle_width_m > 0
    and front_vent_reserve_width_m > 0
    and abs(usable_width_m - (
      rear_aisle_width_m + bed_count * bed_width_m
      + (bed_count - 1) * inter_bed_aisle_width_m + front_vent_reserve_width_m
    )) <= 0.001
  );

update public.greenhouses
set bed_count = 6,
    bed_width_m = 0.7,
    bed_height_m = 0.15,
    rear_aisle_width_m = 1.2,
    inter_bed_aisle_width_m = 0.5,
    front_vent_reserve_width_m = 0.3,
    updated_at = now()
where code = 'YC-TOMATO-01';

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
  bed_zone_count integer;
  workway_zone_count integer;
  rear_zone_count integer;
  vent_zone_count integer;
  service_zone_count integer;
  expected_geometry_keys constant text[] := array[
    'total_span_m', 'usable_width_m', 'length_m', 'rear_wall_height_m',
    'front_eave_height_m', 'ridge_height_m', 'crop_canopy_height_m',
    'plant_rows_per_bed', 'plant_row_spacing_m', 'plant_spacing_m', 'geometry_is_estimate',
    'bed_count', 'bed_width_m', 'bed_height_m', 'rear_aisle_width_m',
    'inter_bed_aisle_width_m', 'front_vent_reserve_width_m'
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
    or (geometry ->> 'bed_count')::integer not between 1 and 20
    or (geometry ->> 'bed_width_m')::numeric <= 0
    or (geometry ->> 'bed_height_m')::numeric <= 0
    or (geometry ->> 'bed_height_m')::numeric >= 1
    or (geometry ->> 'rear_aisle_width_m')::numeric <= 0
    or (geometry ->> 'inter_bed_aisle_width_m')::numeric <= 0
    or (geometry ->> 'front_vent_reserve_width_m')::numeric <= 0
    or abs((geometry ->> 'usable_width_m')::numeric - (
      (geometry ->> 'rear_aisle_width_m')::numeric
      + (geometry ->> 'bed_count')::integer * (geometry ->> 'bed_width_m')::numeric
      + ((geometry ->> 'bed_count')::integer - 1) * (geometry ->> 'inter_bed_aisle_width_m')::numeric
      + (geometry ->> 'front_vent_reserve_width_m')::numeric
    )) > 0.001
    or (geometry ->> 'geometry_is_estimate')::boolean is distinct from true then
    raise exception using errcode = '22023', message = 'greenhouse or cultivation dimensions are invalid';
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

  select count(*) filter (where value ->> 'zone_type' = 'bed')::integer,
    count(*) filter (where value ->> 'zone_type' = 'workway')::integer,
    count(*) filter (where value ->> 'zone_type' = 'rear_aisle')::integer,
    count(*) filter (where value ->> 'zone_type' = 'vent_reserve')::integer,
    count(*) filter (where value ->> 'zone_type' = 'service_area')::integer
  into bed_zone_count, workway_zone_count, rear_zone_count, vent_zone_count, service_zone_count
  from jsonb_array_elements(p_layout -> 'zones') as item(value);

  if bed_zone_count <> (geometry ->> 'bed_count')::integer
    or workway_zone_count <> (geometry ->> 'bed_count')::integer - 1
    or rear_zone_count <> 1 or vent_zone_count <> 1 or service_zone_count <> 1
    or exists (select 1 from jsonb_array_elements(p_layout -> 'zones') as item(value)
      where (value ->> 'zone_type' = 'bed'
          and abs((value ->> 'width_m')::numeric - (geometry ->> 'bed_width_m')::numeric) > 0.001)
        or (value ->> 'zone_type' = 'rear_aisle'
          and abs((value ->> 'width_m')::numeric - (geometry ->> 'rear_aisle_width_m')::numeric) > 0.001)
        or (value ->> 'zone_type' = 'workway'
          and abs((value ->> 'width_m')::numeric - (geometry ->> 'inter_bed_aisle_width_m')::numeric) > 0.001)
        or (value ->> 'zone_type' = 'vent_reserve'
          and abs((value ->> 'width_m')::numeric - (geometry ->> 'front_vent_reserve_width_m')::numeric) > 0.001)) then
    raise exception using errcode = '22023', message = 'cultivation zones do not match the editable dimensions';
  end if;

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
    bed_count = (geometry ->> 'bed_count')::integer,
    bed_width_m = (geometry ->> 'bed_width_m')::numeric,
    bed_height_m = (geometry ->> 'bed_height_m')::numeric,
    rear_aisle_width_m = (geometry ->> 'rear_aisle_width_m')::numeric,
    inter_bed_aisle_width_m = (geometry ->> 'inter_bed_aisle_width_m')::numeric,
    front_vent_reserve_width_m = (geometry ->> 'front_vent_reserve_width_m')::numeric,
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
