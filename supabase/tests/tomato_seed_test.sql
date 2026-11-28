begin;
select
  plan (8);
select
  is ((
      select
        count(*)::integer
      from
        public.greenhouses
      where
        code = 'YC-TOMATO-01'), 1, 'one demo greenhouse exists');
select
  is ((
      select
        count(*)::integer
      from
        public.devices
      where
        code <> 'SIM-ESP32-01'),
      31,
      'gateway, proposed sensor nodes and simulated actuators exist');
select
  is ((
      select
        count(*)::integer
      from
        public.devices
      where
        device_type = 'sensor_node'
        and code <> 'SIM-ESP32-01'), 15, 'three canopy and twelve root-zone sensor nodes exist');
select
  is ((
      select
        count(*)::integer
      from
        public.devices
      where
        device_type = 'actuator'), 15, 'six irrigation valves, a pump, two vents and six fans exist');
select
  is ((
      select
        count(*)::integer
      from
        public.sensor_readings
      where
        to_jsonb (sensor_readings) ->> 'ingest_source' = 'seed'),
      100,
      '100 hourly readings exist');
select
  is ((
      select
        count(*)::integer
      from
        public.sensor_readings
      where
        ingest_source = 'seed'), 100, 'all hourly demo readings are marked as seed data');
select
  is ((
      select
        count(*)::integer
      from
        public.alarms
      where
        id = '6ca86b09-2f34-4d44-9c5e-000000000001'::uuid
        and metric = 'soil_moisture'
        and severity = 'warning'
        and title = '土壤湿度偏低'),
      1,
      'seeded soil moisture alarm retains its identity and content after operational status changes');
select
  ok ((
      select
        count(*) = count(distinct (device_id, metric, recorded_at))
      from
        public.sensor_readings),
      'reading event keys are unique');
select
  *
from
  finish ();
rollback;
