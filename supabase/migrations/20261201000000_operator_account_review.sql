create table private.operator_admin_allowlist (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default pg_catalog.now ()
);

alter table private.operator_admin_allowlist enable row level security;
revoke all on table private.operator_admin_allowlist from public, anon, authenticated;

create table private.operator_access_reviews (
  review_id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid not null,
  reviewed_at timestamptz not null default pg_catalog.now ()
);

create index operator_access_reviews_latest_by_user
  on private.operator_access_reviews (user_id, reviewed_at desc, review_id desc);

alter table private.operator_access_reviews enable row level security;
revoke all on table private.operator_access_reviews from public, anon, authenticated;
revoke all on sequence private.operator_access_reviews_review_id_seq from public, anon, authenticated;

create or replace function private.is_operator_admin ()
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
  as $function$
  select auth.uid () is not null
    and exists (
      select 1
      from private.operator_admin_allowlist as administrator
      where administrator.user_id = auth.uid ()
    );
$function$;

revoke all on function private.is_operator_admin () from public, anon, authenticated;

create or replace function public.current_user_is_operator_admin ()
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
  as $function$
  select private.is_operator_admin ();
$function$;

revoke all on function public.current_user_is_operator_admin () from public, anon, authenticated;
grant execute on function public.current_user_is_operator_admin () to authenticated;

create or replace function public.list_operator_applications ()
  returns table (
    user_id uuid,
    email text,
    created_at timestamptz,
    status text,
    reviewed_at timestamptz
  )
  language plpgsql
  stable
  security definer
  set search_path = ''
  as $function$
begin
  if auth.uid () is null or not private.is_operator_admin () then
    raise exception using errcode = '42501', message = 'operator admin access required';
  end if;

  return query
    with latest_review as (
      select distinct on (review.user_id)
        review.user_id,
        review.status,
        review.reviewed_at
      from private.operator_access_reviews as review
      order by review.user_id, review.reviewed_at desc, review.review_id desc
    )
    select
      applicant.id,
      applicant.email::text,
      applicant.created_at,
      coalesce (latest_review.status, 'pending'),
      latest_review.reviewed_at
    from auth.users as applicant
    left join latest_review on latest_review.user_id = applicant.id
    where applicant.email_confirmed_at is not null
      and coalesce (latest_review.status, 'pending') in ('pending', 'rejected')
      and not exists (
        select 1
        from private.operator_allowlist as operator
        where operator.user_id = applicant.id
      )
    order by applicant.created_at asc, applicant.id asc;
end;
$function$;

revoke all on function public.list_operator_applications () from public, anon, authenticated;
grant execute on function public.list_operator_applications () to authenticated;

create or replace function public.review_operator_application (p_user_id uuid, p_decision text)
  returns void
  language plpgsql
  security definer
  set search_path = ''
  as $function$
declare
  administrator_id uuid := auth.uid ();
  email_confirmed_at timestamptz;
  current_status text;
begin
  if administrator_id is null or not private.is_operator_admin () then
    raise exception using errcode = '42501', message = 'operator admin access required';
  end if;

  if p_decision is null or p_decision not in ('approved', 'rejected', 'reopen') then
    raise exception using errcode = '22023', message = 'invalid review decision';
  end if;

  select applicant.email_confirmed_at
    into email_confirmed_at
    from auth.users as applicant
    where applicant.id = p_user_id
    for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'application not found';
  end if;

  if email_confirmed_at is null then
    raise exception using errcode = 'P0001', message = 'a confirmed email address is required';
  end if;

  select review.status
    into current_status
    from private.operator_access_reviews as review
    where review.user_id = p_user_id
    order by review.reviewed_at desc, review.review_id desc
    limit 1;

  if exists (
    select 1 from private.operator_allowlist as operator
    where operator.user_id = p_user_id
  ) then
    if p_decision = 'approved' then
      return;
    end if;
    raise exception using errcode = 'P0001', message = 'application is already approved';
  end if;

  current_status := coalesce (current_status, 'pending');

  if p_decision = 'approved' then
    if current_status = 'approved' then
      raise exception using errcode = 'P0001', message = 'application is already approved';
    elsif current_status = 'rejected' then
      raise exception using errcode = 'P0001', message = 'reopen the application before approving it';
    end if;

    insert into private.operator_allowlist (user_id)
      values (p_user_id);
    insert into private.operator_access_reviews (user_id, status, reviewed_by)
      values (p_user_id, 'approved', administrator_id);
  elsif p_decision = 'rejected' then
    if current_status = 'approved' then
      raise exception using errcode = 'P0001', message = 'application is already approved';
    elsif current_status = 'rejected' then
      return;
    end if;

    insert into private.operator_access_reviews (user_id, status, reviewed_by)
      values (p_user_id, 'rejected', administrator_id);
  elsif p_decision = 'reopen' then
    if current_status = 'approved' then
      raise exception using errcode = 'P0001', message = 'application is already approved';
    elsif current_status = 'pending' then
      return;
    end if;

    insert into private.operator_access_reviews (user_id, status, reviewed_by)
      values (p_user_id, 'pending', administrator_id);
  end if;
end;
$function$;

revoke all on function public.review_operator_application (uuid, text) from public, anon, authenticated;
grant execute on function public.review_operator_application (uuid, text) to authenticated;
