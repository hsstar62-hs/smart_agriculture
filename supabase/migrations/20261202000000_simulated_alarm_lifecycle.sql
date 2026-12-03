alter table public.alarms
  add column if not exists source text not null default 'rule',
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid;

alter table public.alarms
  drop constraint if exists alarms_source_valid;

alter table public.alarms
  add constraint alarms_source_valid check (source in ('rule', 'simulated'));

create index if not exists alarms_active_greenhouse_opened_at_idx
  on public.alarms (greenhouse_id, opened_at desc)
  where deleted_at is null;

drop policy if exists demo_read_alarms on public.alarms;
create policy demo_read_alarms on public.alarms
  for select to anon, authenticated
  using (
    deleted_at is null
    and exists (
      select 1
      from public.greenhouses as greenhouse
      where greenhouse.id = alarms.greenhouse_id
        and greenhouse.is_demo
    )
  );

drop policy if exists operator_read_alarms on public.alarms;
create policy operator_read_alarms on public.alarms
  for select to authenticated
  using (deleted_at is null and private.is_operator());

create or replace function public.create_simulated_alarm (p_greenhouse_id uuid)
  returns uuid
  language plpgsql
  security definer
  set search_path = ''
  as $function$
declare
  caller_id uuid := auth.uid ();
  greenhouse_is_demo boolean;
  selected_metric text;
  selected_severity text;
  threshold numeric(12, 2);
  actual_value numeric(12, 2);
  matching_device_id uuid;
  alarm_id uuid := pg_catalog.gen_random_uuid ();
  opened_at timestamptz := pg_catalog.now ();
begin
  if caller_id is null or not private.is_operator_admin () then
    raise exception using errcode = '42501', message = 'operator admin access required';
  end if;

  select greenhouse.is_demo
    into greenhouse_is_demo
    from public.greenhouses as greenhouse
    where greenhouse.id = p_greenhouse_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'greenhouse not found';
  end if;
  if greenhouse_is_demo is distinct from true then
    raise exception using errcode = 'P0001', message = 'simulated alarms require a demo greenhouse';
  end if;

  if pg_catalog.random () < 0.5 then
    selected_metric := 'air_temperature';
  else
    selected_metric := 'soil_moisture';
  end if;

  if pg_catalog.random () < 0.5 then
    selected_severity := 'warning';
  else
    selected_severity := 'critical';
  end if;

  if selected_metric = 'air_temperature' then
    if selected_severity = 'warning' then
      threshold := 32.00;
      actual_value := pg_catalog.round((32.05 + pg_catalog.random () * 3.90)::numeric, 2);
    else
      threshold := 36.00;
      actual_value := pg_catalog.round((36.05 + pg_catalog.random () * 2.90)::numeric, 2);
    end if;
  elsif selected_severity = 'warning' then
    threshold := 35.00;
    actual_value := pg_catalog.round((25.05 + pg_catalog.random () * 9.85)::numeric, 2);
  else
    threshold := 25.00;
    actual_value := pg_catalog.round((15.05 + pg_catalog.random () * 9.85)::numeric, 2);
  end if;

  select device.id
    into matching_device_id
    from public.device_sensor_channels as channel
    join public.devices as device on device.id = channel.device_id
    where device.greenhouse_id = p_greenhouse_id
      and device.device_type = 'sensor_node'
      and device.code like 'SIM-%'
      and channel.metric = selected_metric
    order by (device.status_source = 'simulated') desc, device.code
    limit 1;

  insert into public.alarms (
    id,
    greenhouse_id,
    device_id,
    metric,
    severity,
    title,
    details,
    actual_value,
    threshold_value,
    status,
    opened_at,
    source
  ) values (
    alarm_id,
    p_greenhouse_id,
    matching_device_id,
    selected_metric,
    selected_severity,
    case selected_metric
      when 'air_temperature' then '空气温度模拟告警'
      else '土壤水分模拟告警'
    end,
    pg_catalog.format(
      '模拟演示告警：当前值 %s，触发阈值 %s。此记录由管理员按需生成，不代表真实采集。',
      actual_value,
      threshold
    ),
    actual_value,
    threshold,
    'open',
    opened_at,
    'simulated'
  );

  return alarm_id;
end;
$function$;

create or replace function public.soft_delete_simulated_alarm (p_alarm_id uuid)
  returns timestamptz
  language plpgsql
  security definer
  set search_path = ''
  as $function$
declare
  caller_id uuid := auth.uid ();
  current_source text;
  current_status text;
  current_deleted_at timestamptz;
  deletion_time timestamptz := pg_catalog.now ();
begin
  if caller_id is null or not private.is_operator_admin () then
    raise exception using errcode = '42501', message = 'operator admin access required';
  end if;

  select alarm.source, alarm.status, alarm.deleted_at
    into current_source, current_status, current_deleted_at
    from public.alarms as alarm
    where alarm.id = p_alarm_id
    for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'alarm not found';
  end if;
  if current_source <> 'simulated' or current_status <> 'resolved' then
    raise exception using errcode = 'P0001', message = 'only resolved simulated alarms can be deleted';
  end if;
  if current_deleted_at is not null then
    raise exception using errcode = 'P0001', message = 'simulated alarm is already deleted';
  end if;

  update public.alarms
    set deleted_at = deletion_time,
        deleted_by = caller_id
    where id = p_alarm_id;

  return deletion_time;
end;
$function$;

create or replace function public.restore_simulated_alarm (p_alarm_id uuid)
  returns void
  language plpgsql
  security definer
  set search_path = ''
  as $function$
declare
  caller_id uuid := auth.uid ();
  current_source text;
  current_status text;
  current_deleted_at timestamptz;
  current_deleted_by uuid;
begin
  if caller_id is null or not private.is_operator_admin () then
    raise exception using errcode = '42501', message = 'operator admin access required';
  end if;

  select alarm.source, alarm.status, alarm.deleted_at, alarm.deleted_by
    into current_source, current_status, current_deleted_at, current_deleted_by
    from public.alarms as alarm
    where alarm.id = p_alarm_id
    for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'alarm not found';
  end if;
  if current_source <> 'simulated' or current_status <> 'resolved' or current_deleted_at is null then
    raise exception using errcode = 'P0001', message = 'simulated alarm is not deleted or is not eligible for restoration';
  end if;
  if current_deleted_by is distinct from caller_id then
    raise exception using errcode = 'P0001', message = 'only the administrator who deleted this alarm can restore it';
  end if;
  if current_deleted_at < pg_catalog.now () - interval '5 minutes' then
    raise exception using errcode = 'P0001', message = 'simulated alarm restore period has expired';
  end if;

  update public.alarms
    set deleted_at = null,
        deleted_by = null
    where id = p_alarm_id;
end;
$function$;

revoke all on function public.create_simulated_alarm (uuid) from public, anon, authenticated;
revoke all on function public.soft_delete_simulated_alarm (uuid) from public, anon, authenticated;
revoke all on function public.restore_simulated_alarm (uuid) from public, anon, authenticated;

grant execute on function public.create_simulated_alarm (uuid) to authenticated;
grant execute on function public.soft_delete_simulated_alarm (uuid) to authenticated;
grant execute on function public.restore_simulated_alarm (uuid) to authenticated;
