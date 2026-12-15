-- Existing operators remain read-only until assigned. Admin membership stays separate.
create table private.ops_assignments (
  user_id uuid primary key references auth.users on delete cascade,
  job text not null check(job in ('grower','device','network','data','director','viewer')),
  site uuid not null references public.greenhouses,
  assigned_by uuid not null, assigned_at timestamptz not null default now()
);
create table private.ops_events (
  id bigint generated always as identity primary key,
  site uuid not null, actor uuid not null, action text not null, subject uuid, happened timestamptz not null default now()
);
create table private.ops_drills (
  id uuid primary key default gen_random_uuid(),
  site uuid not null references public.greenhouses,
  scenario text not null, team text not null,
  stage int not null default 0, paused boolean not null default false,
  started timestamptz not null default now(), closed timestamptz,
  history jsonb not null default '[]'::jsonb
);
create unique index ops_drill_current on private.ops_drills(site) where closed is null;
alter table private.ops_assignments enable row level security;
alter table private.ops_events enable row level security;
alter table private.ops_drills enable row level security;
revoke all on private.ops_assignments,private.ops_events,private.ops_drills from public,anon,authenticated;

create function public.ops_job() returns text language sql stable security definer set search_path='' as $$
  select case when not coalesce(private.is_operator(),false) then 'none'
    when private.is_operator_admin() then 'admin'
    else coalesce((select job from private.ops_assignments where user_id=auth.uid()),'viewer') end
$$;
create function private.ops_site(g uuid) returns boolean language sql stable security definer set search_path='' as $$
  select private.is_operator() and (private.is_operator_admin() or
    exists(select from private.ops_assignments where user_id=auth.uid() and site=g)
    or (not exists(select from private.ops_assignments where user_id=auth.uid()) and
        exists(select from public.greenhouses where id=g and is_demo)))
$$;
revoke all on function private.ops_site(uuid) from public,anon;
grant execute on function private.ops_site(uuid) to authenticated;

-- Keep the existing public demonstration. Restrict the operator workspace by site and role.
create policy ops_site_scope on public.greenhouses as restrictive for select to authenticated
  using (not private.is_operator() or private.ops_site(id));
create policy ops_device_scope on public.devices as restrictive for select to authenticated
  using (not private.is_operator() or private.ops_site(greenhouse_id));
create policy ops_alarm_scope on public.alarms as restrictive for select to authenticated
  using (not private.is_operator() or (private.ops_site(greenhouse_id) and
    (select public.ops_job()) in ('admin','grower','director','viewer')));
create policy ops_reading_scope on public.sensor_readings as restrictive for select to authenticated
  using (not (select private.is_operator()) or ((select public.ops_job()) <> 'network'
    and device_id in (select id from public.devices)));
create policy ops_zone_scope on public.greenhouse_zones as restrictive for select to authenticated
  using (not private.is_operator() or (private.ops_site(greenhouse_id) and (select public.ops_job()) <> 'data'));
create policy ops_placement_scope on public.device_placements as restrictive for select to authenticated
  using (not private.is_operator() or (private.ops_site(greenhouse_id) and (select public.ops_job()) <> 'data'));
create policy ops_channel_scope on public.device_sensor_channels as restrictive for select to authenticated
  using (not private.is_operator() or ((select public.ops_job()) <> 'data' and device_id in (select id from public.devices)));

create function public.ops_roster() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not private.is_operator_admin() then raise insufficient_privilege; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id',u.id,'email',u.email,'name',left(u.raw_user_meta_data->>'full_name',50),
    'requested',left(u.raw_user_meta_data->>'requested_job',24),
    'site',left(u.raw_user_meta_data->>'requested_site',64),
    'note',left(u.raw_user_meta_data->>'application_note',200),
    'job',case when a.user_id is not null then 'admin' when o.user_id is not null then coalesce(j.job,'viewer') end
  ) order by u.created_at),'[]'::jsonb) from auth.users u
    left join private.operator_allowlist o on o.user_id=u.id
    left join private.operator_admin_allowlist a on a.user_id=u.id
    left join private.ops_assignments j on j.user_id=u.id
    where u.email_confirmed_at is not null);
end $$;

create function public.assign_ops_job(p_user uuid,p_job text,p_site uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not private.is_operator_admin() or p_user=auth.uid() or
    exists(select from private.operator_admin_allowlist where user_id=p_user) then raise insufficient_privilege; end if;
  perform 1 from auth.users where id=p_user and email_confirmed_at is not null for update;
  if not found or not exists(select from public.greenhouses where id=p_site) then raise exception 'invalid assignment'; end if;
  if not exists(select from private.operator_allowlist where user_id=p_user) then
    perform public.review_operator_application(p_user,'approved');
  end if;
  insert into private.ops_assignments(user_id,job,site,assigned_by) values(p_user,p_job,p_site,auth.uid())
  on conflict(user_id) do update set job=excluded.job,site=excluded.site,assigned_by=auth.uid(),assigned_at=now();
  insert into private.ops_events(site,actor,action,subject) values(p_site,auth.uid(),'assign:'||p_job,p_user);
end $$;

create function public.ops_audit() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if public.ops_job() not in ('admin','data') then raise insufficient_privilege; end if;
  return (select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from
    (select happened,action,left(actor::text,8) as actor,left(subject::text,8) as subject
     from private.ops_events where private.ops_site(site) order by id desc limit 100) t);
end $$;

-- The existing business alarm metric enum consists solely of environmental measurements.
create function private.ops_alarm_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is not null and old.status is distinct from new.status then
    if public.ops_job() not in ('admin','grower') or not private.ops_site(old.greenhouse_id)
       or old.deleted_at is not null then raise insufficient_privilege; end if;
    insert into private.ops_events(site,actor,action,subject) values(old.greenhouse_id,auth.uid(),new.status,old.id);
  end if;
  return new;
end $$;
create trigger ops_alarm_guard before update of status on public.alarms
for each row execute function private.ops_alarm_guard();

-- Keep the original implementations private and expose only scoped entry points.
alter function public.save_demo_greenhouse_layout(uuid,jsonb) set schema private;
alter function public.replace_demo_simulated_telemetry(uuid,jsonb) set schema private;
revoke all on function private.save_demo_greenhouse_layout(uuid,jsonb),private.replace_demo_simulated_telemetry(uuid,jsonb) from public,anon,authenticated;
create function public.save_demo_greenhouse_layout(p_greenhouse_id uuid,p_layout jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not private.ops_site(p_greenhouse_id) or public.ops_job() not in ('admin','grower','device')
    then raise insufficient_privilege; end if;
  perform private.save_demo_greenhouse_layout(p_greenhouse_id,p_layout);
end $$;
create function public.replace_demo_simulated_telemetry(p_greenhouse_id uuid,p_snapshot jsonb) returns integer
language plpgsql security definer set search_path='' as $$
begin
  if public.ops_job()<>'admin' then raise insufficient_privilege; end if;
  return private.replace_demo_simulated_telemetry(p_greenhouse_id,p_snapshot);
end $$;

create function public.ops_drill_feed(p_site uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not private.ops_site(p_site) or public.ops_job()='none' then raise insufficient_privilege; end if;
  return (select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (
    select * from private.ops_drills where site=p_site and
      (public.ops_job() in ('admin','director','viewer') or team=public.ops_job() or team='joint')
      order by (closed is null) desc,started desc limit 12) t);
end $$;

create function public.ops_drill_action(p_site uuid,p_action text,p_scenario text,p_id uuid,p_version int,p_note text)
returns void language plpgsql security definer set search_path='' as $$
declare
  j text:=public.ops_job();
  d private.ops_drills%rowtype;
  unit text;
begin
  if j not in ('admin','grower','network','device','data') or not private.ops_site(p_site)
    then raise insufficient_privilege; end if;
  if p_action='start' then
    unit:=case when p_scenario in ('hot','cold','humid','dry','dark') then 'grower'
      when p_scenario in ('offline','drift') then 'device'
      when p_scenario in ('broker','gateway','lag') then 'network'
      when p_scenario in ('missing','repeat') then 'data'
      when p_scenario='compound' then 'joint' end;
    if unit is null or (j<>'admin' and j<>unit and unit<>'joint') then raise insufficient_privilege; end if;
    insert into private.ops_drills(site,scenario,team) values(p_site,p_scenario,unit) returning * into d;
  else
    select * into d from private.ops_drills where id=p_id and site=p_site and closed is null for update;
    if not found or (j<>'admin' and j<>d.team and d.team<>'joint') then raise insufficient_privilege; end if;
    if p_version is distinct from jsonb_array_length(d.history) then raise exception 'stale drill'; end if;
    case
      when p_action='pause' and not d.paused and d.stage<3 then d.paused:=true;
      when p_action='resume' and d.paused then d.paused:=false;
      when p_action='advance' and not d.paused and d.stage<3 then d.stage:=d.stage+1;
      when p_action='ack' and d.stage=3 then d.stage:=4;
      when p_action='recover' and d.stage=4 then d.stage:=5;
      when p_action='finish' and d.stage=5 and length(trim(p_note))>0 then d.stage:=6;d.closed:=now();
      when p_action='stop' then d.closed:=now();d.paused:=false;
      else raise exception 'invalid transition';
    end case;
  end if;
  update private.ops_drills set stage=d.stage,paused=d.paused,closed=d.closed,
    history=d.history||jsonb_build_array(jsonb_build_object('at',now(),'job',j,'action',p_action,'stage',d.stage,
      'note',case when p_action='finish' then left(trim(p_note),200) else '' end)) where id=d.id;
  insert into private.ops_events(site,actor,action,subject) values(p_site,auth.uid(),'drill:'||p_action,d.id);
end $$;
revoke all on function public.ops_job() from public,anon;
grant execute on function public.ops_job() to authenticated;
revoke all on function public.ops_roster() from public,anon;
grant execute on function public.ops_roster() to authenticated;
revoke all on function public.assign_ops_job(uuid,text,uuid) from public,anon;
grant execute on function public.assign_ops_job(uuid,text,uuid) to authenticated;
revoke all on function public.ops_audit() from public,anon;
grant execute on function public.ops_audit() to authenticated;
revoke all on function public.ops_drill_feed(uuid) from public,anon;
grant execute on function public.ops_drill_feed(uuid) to authenticated;
revoke all on function public.ops_drill_action(uuid,text,text,uuid,int,text) from public,anon;
grant execute on function public.ops_drill_action(uuid,text,text,uuid,int,text) to authenticated;
revoke all on function public.save_demo_greenhouse_layout(uuid,jsonb) from public,anon;
grant execute on function public.save_demo_greenhouse_layout(uuid,jsonb) to authenticated;
revoke all on function public.replace_demo_simulated_telemetry(uuid,jsonb) from public,anon;
grant execute on function public.replace_demo_simulated_telemetry(uuid,jsonb) to authenticated;
do $legacy$
begin
  if to_regprocedure('public.delete_resolved_alarm(uuid)') is not null then
    revoke execute on function public.delete_resolved_alarm(uuid) from public,anon,authenticated;
  end if;
end $legacy$;
notify pgrst,'reload schema';
