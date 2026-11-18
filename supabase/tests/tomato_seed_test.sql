begin;
select
  plan (7);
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
        public.devices),
      4,
      'one gateway and three nodes exist');
select
  is ((
      select
        count(*)::integer
      from
        public.devices
      where
        device_type <> 'gateway'), 3, 'three sensor nodes exist');
select
  is ((
      select
        count(*)::integer
      from
        public.sensor_readings),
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
        status = 'open'
        and metric = 'soil_moisture'),
      1,
      'one open soil moisture alarm exists');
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
