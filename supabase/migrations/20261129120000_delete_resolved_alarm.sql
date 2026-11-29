create or replace function public.delete_resolved_alarm (p_alarm_id uuid)
  returns void
  language plpgsql
  security definer
  set search_path = pg_catalog
  as $function$
declare
  alarm_status text;
begin
  if auth.uid () is null or not private.is_operator () then
    raise exception
      using errcode = '42501', message = 'operator access required';
  end if;

  select
    alarm.status
  into
    alarm_status
  from
    public.alarms as alarm
  where
    alarm.id = p_alarm_id
  for update;

  if not found then
    raise exception
      using errcode = 'P0001', message = 'alarm not found';
  end if;

  if alarm_status is distinct from 'resolved' then
    raise exception
      using errcode = 'P0001', message = 'alarm must be resolved before deletion';
  end if;

  delete from public.alarms
  where id = p_alarm_id;
end;
$function$;

revoke all on function public.delete_resolved_alarm (uuid) from public, anon, authenticated;

grant execute on function public.delete_resolved_alarm (uuid) to authenticated;
