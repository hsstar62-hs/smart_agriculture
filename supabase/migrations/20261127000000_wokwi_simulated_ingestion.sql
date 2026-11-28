alter table public.devices
  drop constraint if exists devices_protocol_valid;

alter table public.devices
  add constraint devices_protocol_valid
  check (protocol in ('ethernet', 'zigbee', 'wifi'));

do $migration$
begin
  if not exists (
    select 1
    from public.greenhouses as greenhouse
    where greenhouse.code = 'YC-TOMATO-01' and greenhouse.is_demo
  ) then
    raise exception using errcode = 'P0001', message = 'demo greenhouse YC-TOMATO-01 not found';
  end if;

  if exists (
    select 1
    from public.devices as device
    join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
    where device.code = 'SIM-ESP32-01'
      and (greenhouse.code <> 'YC-TOMATO-01' or device.hardware_model not like 'Wokwi ESP32%')
  ) then
    raise exception using errcode = '23505', message = 'SIM-ESP32-01 is already allocated to another device';
  end if;
end;
$migration$;

insert into public.devices (
  greenhouse_id, code, name, device_type, actuator_type, protocol, hardware_model,
  gateway_id, status, status_source, signal_strength_dbm, last_seen_at
)
select greenhouse.id, 'SIM-ESP32-01', 'Wokwi ESP32 仿真传感节点', 'sensor_node', null,
  'wifi', 'Wokwi ESP32 DevKit v1（仿真节点，未接入实体硬件）', null,
  'offline', 'inventory', null, null
from public.greenhouses as greenhouse
where greenhouse.code = 'YC-TOMATO-01' and greenhouse.is_demo
on conflict (code) do update set
  greenhouse_id = excluded.greenhouse_id,
  name = excluded.name,
  device_type = excluded.device_type,
  actuator_type = excluded.actuator_type,
  protocol = excluded.protocol,
  hardware_model = excluded.hardware_model,
  gateway_id = null,
  status = case when public.devices.status_source = 'simulated' then public.devices.status else 'offline' end,
  status_source = case when public.devices.status_source = 'simulated' then 'simulated' else 'inventory' end,
  signal_strength_dbm = null,
  last_seen_at = case when public.devices.status_source = 'simulated' then public.devices.last_seen_at else null end
where public.devices.greenhouse_id = excluded.greenhouse_id;

insert into public.device_sensor_channels (
  device_id, channel_code, metric, unit, offset_x_m, offset_y_m, offset_z_m, height_reference
)
select device.id, channel.channel_code, channel.metric, channel.unit,
  0, 0, 0, channel.height_reference
from public.devices as device
join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
cross join (values
  ('AIR-T'::text, 'air_temperature'::text, '°C'::text, 'canopy_air'::text),
  ('AIR-H'::text, 'air_humidity'::text, '%'::text, 'canopy_air'::text),
  ('SOIL-M'::text, 'soil_moisture'::text, '%'::text, 'root_depth'::text),
  ('LIGHT'::text, 'light_intensity'::text, 'lx'::text, 'canopy_top'::text)
) as channel(channel_code, metric, unit, height_reference)
where greenhouse.code = 'YC-TOMATO-01' and device.code = 'SIM-ESP32-01'
on conflict (device_id, channel_code) do update set
  metric = excluded.metric,
  unit = excluded.unit,
  offset_x_m = excluded.offset_x_m,
  offset_y_m = excluded.offset_y_m,
  offset_z_m = excluded.offset_z_m,
  height_reference = excluded.height_reference;

insert into public.device_placements (
  device_id, greenhouse_id, zone_id, x_m, y_m, z_m, height_reference,
  position_source, placement_status, location_note
)
select device.id, device.greenhouse_id, null, null, null, null, 'canopy',
  'auto', 'unplaced', 'Wokwi 仿真节点，无对应实体点位'
from public.devices as device
join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
where greenhouse.code = 'YC-TOMATO-01' and device.code = 'SIM-ESP32-01'
on conflict (device_id) do update set
  greenhouse_id = excluded.greenhouse_id,
  zone_id = null,
  x_m = null,
  y_m = null,
  z_m = null,
  height_reference = excluded.height_reference,
  position_source = excluded.position_source,
  placement_status = 'unplaced',
  location_note = excluded.location_note,
  updated_at = now();
