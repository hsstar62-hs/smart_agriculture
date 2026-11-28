create extension if not exists pg_cron with schema pg_catalog;

do $setup$
declare
  existing_job_id bigint;
begin
  select jobid into existing_job_id
  from cron.job
  where jobname = 'tomato-simulated-telemetry-cleanup';

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;

  perform cron.schedule(
    'tomato-simulated-telemetry-cleanup',
    '17 3 * * *',
    $cleanup$
      delete from public.sensor_readings as reading
      using public.devices as device, public.greenhouses as greenhouse
      where reading.device_id = device.id
        and device.greenhouse_id = greenhouse.id
        and greenhouse.is_demo is true
        and reading.ingest_source = 'simulated'
        and reading.recorded_at < now() - interval '10 days';
    $cleanup$
  );
end;
$setup$;
