-- Keep the client and database layout validators consistent at millimeter
-- precision. JSON serialization can introduce sub-millimeter binary-float
-- differences in otherwise contiguous user-entered sections.
do $migration$
declare
  function_body text;
  width_check text := 'functional_width <> (geometry ->> ''usable_width_m'')::numeric';
  boundary_check text := 'previous_end <> y_start';
begin
  select procedure.prosrc into function_body
  from pg_catalog.pg_proc as procedure
  where procedure.oid = 'public.save_demo_greenhouse_layout(uuid,jsonb)'::regprocedure;

  if function_body is null
    or (length(function_body) - length(replace(function_body, width_check, ''))) / length(width_check) <> 1
    or (length(function_body) - length(replace(function_body, boundary_check, ''))) / length(boundary_check) <> 1 then
    raise exception 'save_demo_greenhouse_layout definition differs from the expected source';
  end if;

  function_body := replace(
    function_body,
    width_check,
    'abs(functional_width - (geometry ->> ''usable_width_m'')::numeric) > 0.001'
  );
  function_body := replace(
    function_body,
    boundary_check,
    'abs(previous_end - y_start) > 0.001'
  );

  execute format(
    'create or replace function public.save_demo_greenhouse_layout(p_greenhouse_id uuid, p_layout jsonb) returns void language plpgsql security definer set search_path = pg_catalog, public as %L',
    function_body
  );
end
$migration$;
