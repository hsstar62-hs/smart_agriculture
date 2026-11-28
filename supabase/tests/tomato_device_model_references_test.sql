begin;
select plan(9);

select is((
  select device.hardware_model
  from public.devices as device
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01' and device.code = 'GW-01'
), 'TI CC2530 协调器 + 以太网网关（方案参考）', 'gateway uses a coordinator and Ethernet gateway reference');

select is((
  select count(*)::integer
  from public.devices as device
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01'
    and device.device_type = 'sensor_node'
    and device.code in ('STM32-T01', 'STM32-T03', 'SIM-AIR-E')
    and device.hardware_model = 'STM32F103C8T6 + SHT30 + BH1750FVI（方案参考）'
), 3, 'all three canopy nodes use the environmental sensor reference');

select is((
  select count(*)::integer
  from public.devices as device
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01'
    and device.device_type = 'sensor_node'
    and (device.code = 'STM32-T02' or device.code like 'SIM-ROOT-%')
    and device.hardware_model = 'STM32F103C8T6 + SEN0193 ×2（方案参考）'
), 12, 'all twelve root nodes use two soil probes as a reference');

select is((
  select count(*)::integer
  from public.devices as device
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01'
    and device.actuator_type = 'irrigation_valve'
    and device.hardware_model = 'DN20 / 24V 常闭电磁阀（规格估算）'
), 6, 'irrigation valves have an estimated common specification');

select is((
  select device.hardware_model
  from public.devices as device
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01' and device.actuator_type = 'water_pump'
), '约 0.37kW 离心泵（流量 / 扬程待核）', 'water pump reference remains explicitly provisional');

select is((
  select count(*)::integer
  from public.devices as device
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01'
    and device.actuator_type = 'vent_drive'
    and device.hardware_model = '24V 棚用卷膜减速电机（推力待核）'
), 2, 'vent drives have an estimated greenhouse motor specification');

select is((
  select count(*)::integer
  from public.devices as device
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01'
    and device.actuator_type = 'circulation_fan'
    and device.hardware_model = '约 400mm 温室循环风机（风量待核）'
), 6, 'circulation fans have an estimated common size');

select ok(not exists (
  select 1
  from public.devices as device
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01'
    and device.hardware_model = '模拟档案（未选型、未接入硬件）'
), 'the demo inventory has no generic unselected model placeholder');

select ok((
  select count(*) = 31 and bool_and(
    device.hardware_model like '%方案参考%'
    or device.hardware_model like '%规格估算%'
    or device.hardware_model like '%待核%'
  )
  from public.devices as device
  join public.greenhouses as greenhouse on greenhouse.id = device.greenhouse_id
  where greenhouse.code = 'YC-TOMATO-01'
    and device.code <> 'SIM-ESP32-01'
), 'all 31 demo inventory rows retain a clearly provisional model reference');

select * from finish();
rollback;
