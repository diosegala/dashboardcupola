-- Read-only regression checks. Every returned check must be true.
-- Run each statement separately so its local claims apply only to that statement.
select
  has_function_privilege('authenticated', 'public.get_event_params(uuid)', 'EXECUTE') as authenticated_can_execute,
  exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'get_event_params'
      and p.prosecdef and p.provolatile = 's' and p.proconfig @> array['search_path=public']) as safe_read_function,
  exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'crm_sync_state'
    and policyname = 'View crm_sync_state of allowed accounts' and cmd = 'SELECT'
    and roles = array['authenticated']::name[] and qual = 'can_see_crm_account(crm_account)') as scoped_sync_read,
  has_table_privilege('authenticated', 'public.crm_sync_state', 'SELECT') as sync_read_grant;

with context as materialized (
  select set_config('request.jwt.claims', '{"role":"anon"}', true) as claims
)
select count(*) > 0 and bool_and(public.get_event_params(case when context.claims is not null then e.id end) is null)
  as anonymous_gets_no_event_params
from public.events e cross join context;

with test_user as materialized (
  select user_id from public.user_roles where role = 'seller' order by user_id limit 1
), context as materialized (
  select u.user_id, set_config('request.jwt.claims', jsonb_build_object('sub', u.user_id, 'role', 'authenticated')::text, true) as claims
  from test_user u
), cases as (
  select e.id, public.get_event_params(case when c.claims is not null then e.id end) as actual,
    case when exists (select 1 from public.user_event_scope s where s.user_id = c.user_id and s.all_events)
      or exists (select 1 from public.event_users u where u.user_id = c.user_id and u.event_id = e.id)
    then (select jsonb_build_object('evento', sc.field_mapping -> '_config' -> 'evento', 'crm_account', sc.crm_account,
      'funis_ingressos', coalesce((select jsonb_agg((p ->> 'pipeline_pd_id')::int)
        from jsonb_array_elements(coalesce(sc.pipelines, '[]'::jsonb)) p where p ->> 'represents' = 'ingressos'), '[]'::jsonb))
      from public.sponsorship_config sc where sc.event_id = e.id) else null end as expected
  from public.events e cross join context c
)
select count(*) > 0 and bool_and(actual is not distinct from expected) as seller_params_match_allowed_event_config from cases;
