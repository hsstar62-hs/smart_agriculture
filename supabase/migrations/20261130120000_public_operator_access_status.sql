create or replace function public.current_user_is_operator ()
  returns boolean
  language sql
  stable
  security definer
  set search_path = pg_catalog
  as $function$
  select
    auth.uid () is not null
    and private.is_operator ();
$function$;

revoke all on function public.current_user_is_operator () from public, anon, authenticated;

grant execute on function public.current_user_is_operator () to authenticated;
