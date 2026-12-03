begin;
select no_plan();

create function pg_temp.review_application_count (target_email text)
  returns integer
  language plpgsql
  as $function$
declare
  application_count integer;
begin
  execute 'select count(*)::integer from public.list_operator_applications() where email = $1'
    into application_count using target_email;
  return application_count;
exception
  when undefined_function then
    return -1;
end;
$function$;

create function pg_temp.review_application_status (target_email text)
  returns text
  language plpgsql
  as $function$
declare
  application_status text;
begin
  execute 'select status from public.list_operator_applications() where email = $1'
    into application_status using target_email;
  return application_status;
exception
  when undefined_function then
    return null;
end;
$function$;

create function pg_temp.current_admin_status ()
  returns boolean
  language plpgsql
  as $function$
declare
  administrator_status boolean;
begin
  execute 'select public.current_user_is_operator_admin()' into administrator_status;
  return administrator_status;
exception
  when undefined_function then
    return false;
end;
$function$;

create function pg_temp.operator_is_allowlisted (target_user_id uuid)
  returns boolean
  language sql
  security definer
  set search_path = ''
  as $function$
  select exists (
    select 1 from private.operator_allowlist as operator
    where operator.user_id = target_user_id
  );
$function$;

create function pg_temp.review_history_count (target_user_id uuid)
  returns integer
  language sql
  security definer
  set search_path = ''
  as $function$
  select count(*)::integer
  from private.operator_access_reviews as review
  where review.user_id = target_user_id;
$function$;

create function pg_temp.last_review_was_by (target_user_id uuid, reviewer_id uuid)
  returns boolean
  language sql
  security definer
  set search_path = ''
  as $function$
  select exists (
    select 1
    from private.operator_access_reviews as review
    where review.user_id = target_user_id
      and review.reviewed_by = reviewer_id
      and review.review_id = (
        select max(latest.review_id)
        from private.operator_access_reviews as latest
        where latest.user_id = target_user_id
      )
  );
$function$;

create function pg_temp.review_history_by_reviewer_count (reviewer_id uuid)
  returns integer
  language sql
  security definer
  set search_path = ''
  as $function$
  select count(*)::integer
  from private.operator_access_reviews as review
  where review.reviewed_by = reviewer_id;
$function$;

select has_table ('private', 'operator_admin_allowlist', 'a private administrator allowlist exists');
select has_table ('private', 'operator_access_reviews', 'private operator review history exists');
select ok (coalesce((select relrowsecurity from pg_class where oid = to_regclass('private.operator_admin_allowlist')), false), 'administrator allowlist has RLS enabled');
select ok (coalesce((select relrowsecurity from pg_class where oid = to_regclass('private.operator_access_reviews')), false), 'review history has RLS enabled');
select ok (not coalesce(has_table_privilege('authenticated', to_regclass('private.operator_admin_allowlist'), 'SELECT'), false), 'authenticated users cannot read the administrator allowlist directly');
select ok (not coalesce(has_table_privilege('authenticated', to_regclass('private.operator_access_reviews'), 'SELECT'), false), 'authenticated users cannot read review history directly');

select ok (to_regprocedure('private.is_operator_admin()') is not null, 'the private administrator authorization helper exists');
select ok (to_regprocedure('public.current_user_is_operator_admin()') is not null, 'the caller-only administrator status RPC exists');
select ok (to_regprocedure('public.list_operator_applications()') is not null, 'the administrator-only application list RPC exists');
select ok (to_regprocedure('public.review_operator_application(uuid,text)') is not null, 'the administrator-only review RPC exists');
select ok (coalesce((select prosecdef and provolatile = 's' and proconfig @> array['search_path=""'] from pg_proc where oid = to_regprocedure('private.is_operator_admin()')), false), 'administrator helper is stable, definer-scoped, and has an empty search path');
select ok (coalesce((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = to_regprocedure('public.current_user_is_operator_admin()')), false), 'administrator status RPC is definer-scoped and has an empty search path');
select ok (coalesce((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = to_regprocedure('public.list_operator_applications()')), false), 'application list RPC is definer-scoped and has an empty search path');
select ok (coalesce((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = to_regprocedure('public.review_operator_application(uuid,text)')), false), 'review RPC is definer-scoped and has an empty search path');

select ok (to_regprocedure('public.current_user_is_operator_admin()') is not null and not has_function_privilege('anon', to_regprocedure('public.current_user_is_operator_admin()')::oid, 'EXECUTE'), 'anon cannot execute the administrator status RPC');
select ok (to_regprocedure('public.list_operator_applications()') is not null and not has_function_privilege('anon', to_regprocedure('public.list_operator_applications()')::oid, 'EXECUTE'), 'anon cannot execute the application list RPC');
select ok (to_regprocedure('public.review_operator_application(uuid,text)') is not null and not has_function_privilege('anon', to_regprocedure('public.review_operator_application(uuid,text)')::oid, 'EXECUTE'), 'anon cannot execute the review RPC');
select ok (to_regprocedure('public.list_operator_applications()') is not null and not exists (select 1 from pg_proc cross join lateral aclexplode(coalesce(proacl, acldefault('f', proowner))) as privilege where oid = to_regprocedure('public.list_operator_applications()') and privilege.grantee = 0 and privilege.privilege_type = 'EXECUTE'), 'PUBLIC has no execute grant on the application list RPC');
select ok (to_regprocedure('public.review_operator_application(uuid,text)') is not null and not exists (select 1 from pg_proc cross join lateral aclexplode(coalesce(proacl, acldefault('f', proowner))) as privilege where oid = to_regprocedure('public.review_operator_application(uuid,text)') and privilege.grantee = 0 and privilege.privilege_type = 'EXECUTE'), 'PUBLIC has no execute grant on the review RPC');
select ok (to_regprocedure('public.current_user_is_operator_admin()') is not null and has_function_privilege('authenticated', to_regprocedure('public.current_user_is_operator_admin()')::oid, 'EXECUTE'), 'authenticated users can call only their own administrator status RPC');
select ok (to_regprocedure('public.list_operator_applications()') is not null and has_function_privilege('authenticated', to_regprocedure('public.list_operator_applications()')::oid, 'EXECUTE'), 'authenticated callers can reach the list RPC whose body enforces administrator access');
select ok (to_regprocedure('public.review_operator_application(uuid,text)') is not null and has_function_privilege('authenticated', to_regprocedure('public.review_operator_application(uuid,text)')::oid, 'EXECUTE'), 'authenticated callers can reach the review RPC whose body enforces administrator access');

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'review-admin@example.test', crypt('test-password', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('22222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'review-operator@example.test', crypt('test-password', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('33333333-3333-4333-8333-333333333333', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'review-pending@example.test', crypt('test-password', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('44444444-4444-4444-8444-444444444444', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'review-unverified@example.test', crypt('test-password', gen_salt('bf')), null, now(), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('55555555-5555-4555-8555-555555555555', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'review-rejected@example.test', crypt('test-password', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}', '{}');

insert into private.operator_allowlist (user_id)
values ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222')
on conflict (user_id) do nothing;

do $fixture$
begin
  if to_regclass('private.operator_admin_allowlist') is not null then
    execute $insert$
      insert into private.operator_admin_allowlist (user_id)
      values ('11111111-1111-4111-8111-111111111111')
      on conflict (user_id) do nothing
    $insert$;
  end if;
end
$fixture$;

select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
set local role authenticated;
select is (pg_temp.current_admin_status(), false, 'a regular operator is not an administrator');
select throws_ok ('select * from public.list_operator_applications()', '42501', 'operator admin access required', 'a regular operator cannot list account applications');
select throws_ok ($$select public.review_operator_application('33333333-3333-4333-8333-333333333333', 'approved')$$, '42501', 'operator admin access required', 'a regular operator cannot approve an account through the RPC');
reset role;

select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select is (pg_temp.current_admin_status(), true, 'the explicitly allowlisted administrator receives a true status');
select is (pg_temp.review_application_count('review-pending@example.test'), 1, 'a verified, non-allowlisted user appears as pending');
select is (pg_temp.review_application_count('review-rejected@example.test'), 1, 'a verified rejected user remains available to an administrator');
select is (pg_temp.review_application_count('review-unverified@example.test'), 0, 'an unverified email is excluded from the application list');
select is (pg_temp.review_application_count('review-operator@example.test'), 0, 'an existing operator is excluded from the application list');
select is (pg_temp.review_history_count('33333333-3333-4333-8333-333333333333'), 0, 'new applications start without fabricated review history');
select lives_ok ($$select public.review_operator_application('33333333-3333-4333-8333-333333333333', 'approved')$$, 'the administrator can approve a verified pending applicant');
select ok (pg_temp.operator_is_allowlisted('33333333-3333-4333-8333-333333333333'), 'approval grants access through the existing operator allowlist');
select is (pg_temp.review_history_count('33333333-3333-4333-8333-333333333333'), 1, 'approval appends a review-history event');
select ok (pg_temp.last_review_was_by('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111'), 'the review history records the administrator who approved');
select is (pg_temp.review_application_count('review-pending@example.test'), 0, 'an approved applicant leaves the pending/rejected list');
select lives_ok ($$select public.review_operator_application('33333333-3333-4333-8333-333333333333', 'approved')$$, 'repeating an approval is safe and idempotent');
select is (pg_temp.review_history_count('33333333-3333-4333-8333-333333333333'), 1, 'an idempotent approval does not create duplicate audit events');
select throws_ok ($$select public.review_operator_application('44444444-4444-4444-8444-444444444444', 'approved')$$, 'P0001', 'a confirmed email address is required', 'an unverified user cannot be approved');
select ok (not pg_temp.operator_is_allowlisted('44444444-4444-4444-8444-444444444444'), 'a failed unverified approval does not grant operator access');
select lives_ok ($$select public.review_operator_application('55555555-5555-4555-8555-555555555555', 'rejected')$$, 'the administrator can reject a verified pending applicant');
select ok (not pg_temp.operator_is_allowlisted('55555555-5555-4555-8555-555555555555'), 'rejecting does not grant operator access');
select is (pg_temp.review_history_count('55555555-5555-4555-8555-555555555555'), 1, 'rejection is recorded in the private review history');
select is (pg_temp.review_application_status('review-rejected@example.test'), 'rejected', 'the rejected decision is shown in the application list');
select lives_ok ($$select public.review_operator_application('55555555-5555-4555-8555-555555555555', 'reopen')$$, 'the administrator can reopen a rejected application');
select is (pg_temp.review_application_status('review-rejected@example.test'), 'pending', 'reopening changes the visible state back to pending');
select is (pg_temp.review_history_count('55555555-5555-4555-8555-555555555555'), 2, 'reopening appends a new history event rather than erasing rejection');
select lives_ok ($$select public.review_operator_application('55555555-5555-4555-8555-555555555555', 'reopen')$$, 'repeating reopen is safe and idempotent');
select is (pg_temp.review_history_count('55555555-5555-4555-8555-555555555555'), 2, 'an idempotent reopen does not create duplicate audit events');
select throws_ok ($$select public.review_operator_application('33333333-3333-4333-8333-333333333333', 'rejected')$$, 'P0001', 'application is already approved', 'an approved operator cannot be removed using the rejection action');
select throws_ok ($$select public.review_operator_application('33333333-3333-4333-8333-333333333333', 'invalid')$$, '22023', 'invalid review decision', 'unknown review decisions are rejected');
select throws_ok ($$select public.review_operator_application('33333333-3333-4333-8333-333333333333', null)$$, '22023', 'invalid review decision', 'a missing review decision is rejected');
select throws_ok ($$select public.review_operator_application('99999999-9999-4999-8999-999999999999', 'approved')$$, 'P0001', 'application not found', 'an unknown auth user cannot be approved');
reset role;

select is (pg_temp.review_history_by_reviewer_count('11111111-1111-4111-8111-111111111111'), 3, 'the administrator has three durable review audit events');
delete from auth.users where id = '11111111-1111-4111-8111-111111111111';
select is (pg_temp.review_history_by_reviewer_count('11111111-1111-4111-8111-111111111111'), 3, 'deleting an administrator preserves their review audit events');
select ok (pg_temp.last_review_was_by('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111'), 'preserved audit events retain the reviewer UUID');

select * from finish ();
rollback;
