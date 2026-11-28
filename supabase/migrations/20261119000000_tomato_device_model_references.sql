update public.devices as device
set hardware_model = case
  when device.code = 'GW-01' and device.device_type = 'gateway' then
    'TI CC2530 协调器 + 以太网网关（方案参考）'
  when device.device_type = 'sensor_node' and device.code in ('STM32-T01', 'STM32-T03', 'SIM-AIR-E') then
    'STM32F103C8T6 + SHT30 + BH1750FVI（方案参考）'
  when device.device_type = 'sensor_node' and (device.code = 'STM32-T02' or device.code like 'SIM-ROOT-%') then
    'STM32F103C8T6 + SEN0193 ×2（方案参考）'
  when device.device_type = 'actuator' and device.actuator_type = 'irrigation_valve' then
    'DN20 / 24V 常闭电磁阀（规格估算）'
  when device.device_type = 'actuator' and device.actuator_type = 'water_pump' then
    '约 0.37kW 离心泵（流量 / 扬程待核）'
  when device.device_type = 'actuator' and device.actuator_type = 'vent_drive' then
    '24V 棚用卷膜减速电机（推力待核）'
  when device.device_type = 'actuator' and device.actuator_type = 'circulation_fan' then
    '约 400mm 温室循环风机（风量待核）'
  else device.hardware_model
end
from public.greenhouses as greenhouse
where greenhouse.id = device.greenhouse_id
  and greenhouse.code = 'YC-TOMATO-01'
  and (
    (device.code = 'GW-01' and device.device_type = 'gateway')
    or (device.device_type = 'sensor_node' and (
      device.code in ('STM32-T01', 'STM32-T02', 'STM32-T03', 'SIM-AIR-E')
      or device.code like 'SIM-ROOT-%'
    ))
    or (device.device_type = 'actuator' and device.actuator_type in (
      'irrigation_valve', 'water_pump', 'vent_drive', 'circulation_fan'
    ))
  );
