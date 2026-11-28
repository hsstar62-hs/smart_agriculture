begin;
insert into public.greenhouses (code, name, province, city, crop, area_m2, responsible_person, is_demo)
  values ('YC-TOMATO-01', '运城番茄示范温室', '山西省', '运城市', '番茄', 656.0, '演示值守员', true)
on conflict (code)
  do update set
    name = excluded.name,
    province = excluded.province,
    city = excluded.city,
    crop = excluded.crop,
    area_m2 = excluded.area_m2,
    responsible_person = excluded.responsible_person,
    is_demo = excluded.is_demo;
insert into public.devices (greenhouse_id, code, name, device_type, protocol, hardware_model, gateway_id, status, status_source, signal_strength_dbm, last_seen_at)
select
  greenhouse.id,
  'GW-01',
  'ZigBee 边缘网关模拟档案',
  'gateway',
  'ethernet',
  'TI CC2530 协调器 + 以太网网关（方案参考）',
  null,
  'maintenance',
  'inventory',
  null,
  null
from
  public.greenhouses as greenhouse
where
  greenhouse.code = 'YC-TOMATO-01'
on conflict (code)
  do update set
    greenhouse_id = excluded.greenhouse_id,
    name = excluded.name,
    device_type = excluded.device_type,
    protocol = excluded.protocol,
    hardware_model = excluded.hardware_model,
    gateway_id = excluded.gateway_id,
    status = excluded.status,
    status_source = excluded.status_source,
    signal_strength_dbm = excluded.signal_strength_dbm,
    last_seen_at = excluded.last_seen_at;
insert into public.devices (greenhouse_id, code, name, device_type, protocol, hardware_model, gateway_id, status, status_source, signal_strength_dbm, last_seen_at)
select
  greenhouse.id,
  node.code,
  node.name,
  'sensor_node',
  'zigbee',
  node.hardware_model,
  gateway.id,
  'maintenance',
  'inventory',
  node.signal_strength_dbm,
  null
from
  public.greenhouses as greenhouse
  join public.devices as gateway on gateway.code = 'GW-01'
  cross join (
    values ('STM32-T01', '西侧冠层环境模拟节点', 'STM32F103C8T6 + SHT30 + BH1750FVI（方案参考）', - 51::smallint),
      ('STM32-T02', '1号垄西侧根区模拟节点', 'STM32F103C8T6 + SEN0193 ×2（方案参考）', - 58::smallint),
      ('STM32-T03', '中段冠层环境模拟节点', 'STM32F103C8T6 + SHT30 + BH1750FVI（方案参考）', - 62::smallint)) as node (code, name, hardware_model, signal_strength_dbm)
where
  greenhouse.code = 'YC-TOMATO-01'
on conflict (code)
  do update set
    greenhouse_id = excluded.greenhouse_id,
    name = excluded.name,
    device_type = excluded.device_type,
    protocol = excluded.protocol,
    hardware_model = excluded.hardware_model,
    gateway_id = excluded.gateway_id,
    status = excluded.status,
    status_source = excluded.status_source,
    signal_strength_dbm = excluded.signal_strength_dbm,
    last_seen_at = excluded.last_seen_at;
delete from public.sensor_readings as reading using public.devices as device
where reading.device_id = device.id
  and (device.code, reading.metric) in (('STM32-T01', 'air_temperature'), ('STM32-T01', 'air_humidity'), ('STM32-T02', 'soil_moisture'), ('STM32-T03', 'light_intensity'))
  and not (reading.recorded_at >= date_trunc('hour', now()) - interval '24 hours'
    and reading.recorded_at <= date_trunc('hour', now()));
with hourly_samples as (
  select
    sampled_at,
    extract(epoch from sampled_at) / 86400.0 as day_phase
  from
    generate_series(date_trunc('hour', now()) - interval '24 hours', date_trunc('hour', now()), interval '1 hour') as sampled_at
),
device_metrics as (
  select
    *
  from (
    values ('STM32-T01', 'air_temperature', '°C'),
      ('STM32-T01', 'air_humidity', '%'),
      ('STM32-T02', 'soil_moisture', '%'),
      ('STM32-T03', 'light_intensity', 'lx')) as metric_map (device_code, metric, unit)
),
generated_readings as (
  select
    device.id as device_id, metric_map.metric, case metric_map.metric
    when 'air_temperature' then
      round((23 + 4 * sin(2 * pi() * sample.day_phase))::numeric, 2)
    when 'air_humidity' then
      round((68 - 8 * sin(2 * pi() * sample.day_phase))::numeric, 2)
    when 'soil_moisture' then
      round((37 + 3 * cos(2 * pi() * sample.day_phase))::numeric, 2)
    when 'light_intensity' then
      round((
        case when extract(hour from sample.sampled_at at time zone 'Asia/Shanghai') between 6 and 18 then
          8000 + 26000 * sin(pi() * (extract(hour from sample.sampled_at at time zone 'Asia/Shanghai') - 6) / 12)
        else
          0
        end)::numeric, 2)
    end as value,
    metric_map.unit,
    sample.sampled_at as recorded_at,
    sample.sampled_at + interval '2 minutes' as received_at
  from
    hourly_samples as sample
    cross join device_metrics as metric_map
    join public.devices as device on device.code = metric_map.device_code)
insert into public.sensor_readings (device_id, metric, value, unit, recorded_at, received_at, quality, ingest_source)
select
  device_id,
  metric,
  value,
  unit,
  recorded_at,
  received_at,
  'good',
  'seed'
from
  generated_readings
on conflict (device_id,
  metric,
  recorded_at)
  do update set
    value = excluded.value,
    unit = excluded.unit,
    received_at = excluded.received_at,
    quality = excluded.quality,
    ingest_source = 'seed';
insert into public.alarms (id, greenhouse_id, device_id, metric, severity, title, details, actual_value, threshold_value, status, opened_at, acknowledged_at, acknowledged_by, resolved_at)
select
  '6ca86b09-2f34-4d44-9c5e-000000000001'::uuid,
  greenhouse.id,
  device.id,
  'soil_moisture',
  'warning',
  '土壤湿度偏低',
  '演示告警：土壤湿度低于设定阈值，请检查灌溉状态。',
  32.40,
  35.00,
  'open',
  date_trunc('hour', now()) - interval '2 hours',
  null,
  null,
  null
from
  public.greenhouses as greenhouse
  join public.devices as device on device.code = 'STM32-T02'
where
  greenhouse.code = 'YC-TOMATO-01'
on conflict (id)
  do update set
    greenhouse_id = excluded.greenhouse_id,
    device_id = excluded.device_id,
    metric = excluded.metric,
    severity = excluded.severity,
    title = excluded.title,
    details = excluded.details,
    actual_value = excluded.actual_value,
    threshold_value = excluded.threshold_value,
    status = excluded.status,
    opened_at = least (public.alarms.opened_at, excluded.opened_at),
    acknowledged_at = null,
    acknowledged_by = null,
    resolved_at = null;
commit;
