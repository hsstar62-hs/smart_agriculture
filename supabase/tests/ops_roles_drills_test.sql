begin;
insert into auth.users(id,email,email_confirmed_at,created_at,updated_at,raw_user_meta_data)
select ('aaa00000-0000-4000-8000-00000000000'||i)::uuid, 'demo'||i||'@example.test',now(),now(),now(),'{"requested_job":"grower"}'::jsonb
from generate_series(1,3) i;
insert into private.operator_allowlist(user_id) values ('aaa00000-0000-4000-8000-000000000001'),('aaa00000-0000-4000-8000-000000000003');
insert into private.operator_admin_allowlist(user_id) values ('aaa00000-0000-4000-8000-000000000001');
set local role authenticated;
do $$
declare
  root uuid:='aaa00000-0000-4000-8000-000000000001';
  applicant uuid:='aaa00000-0000-4000-8000-000000000002';
  g uuid;
  d uuid;
  before_count int;
  act text;
  j text;
  ver int:=1;
begin
  perform set_config('request.jwt.claim.sub',root::text,true);
  assert public.ops_job()='admin';
  select id into strict g from public.greenhouses where is_demo limit 1;
  select count(*) into before_count from public.alarms;
  assert jsonb_array_length(public.ops_roster())>=3;
  perform set_config('request.jwt.claim.sub','aaa00000-0000-4000-8000-000000000003',true);
  assert public.ops_job()='viewer';
  perform set_config('request.jwt.claim.sub',applicant::text,true);
  assert public.ops_job()='none';
  foreach j in array array['director','network','device','data','grower'] loop
    perform set_config('request.jwt.claim.sub',root::text,true);
    perform public.assign_ops_job(applicant,j,g);
    perform set_config('request.jwt.claim.sub',applicant::text,true);
    assert public.ops_job()=j;
    assert exists(select from public.greenhouses where id=g);
    perform id from public.sensor_readings limit 1;
    if j='network' then assert not found; end if;
    if j='data' then assert jsonb_array_length(public.ops_audit())>0; end if;
    if j<>'grower' then
      begin
        perform public.ops_drill_action(g,'start','hot',null,0,'');
        raise exception 'unexpected scenario';
      exception when insufficient_privilege then null; end;
    end if;
  end loop;
  perform public.ops_drill_action(g,'start','hot',null,0,'');
  d:=(public.ops_drill_feed(g)->0->>'id')::uuid;
  assert d is not null;
  foreach act in array array['pause','resume','advance','advance','advance','ack','recover','finish'] loop
    perform public.ops_drill_action(g,act,'',d,ver,'检查通风');
    ver:=ver+1;
  end loop;
  assert public.ops_drill_feed(g)->0->>'stage'='6';
  assert jsonb_array_length(public.ops_drill_feed(g)->0->'history')=9;
  perform set_config('request.jwt.claim.sub',root::text,true);
  assert before_count=(select count(*) from public.alarms);
  raise notice 'roles + drill lifecycle passed';
end $$;
rollback;
