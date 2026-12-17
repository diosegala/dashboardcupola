create or replace function public.get_event_params(p_event_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'evento', c.field_mapping -> '_config' -> 'evento',
    'crm_account', c.crm_account,
    'funis_ingressos', coalesce((
      select jsonb_agg((p ->> 'pipeline_pd_id')::int)
      from jsonb_array_elements(coalesce(c.pipelines, '[]'::jsonb)) p
      where p ->> 'represents' = 'ingressos'
    ), '[]'::jsonb)
  )
  from sponsorship_config c
  where c.event_id = p_event_id
    and public.can_see_event(p_event_id);
$$;

grant execute on function public.get_event_params(uuid) to authenticated;

create policy "View crm_sync_state of allowed accounts"
on public.crm_sync_state
for select
to authenticated
using (public.can_see_crm_account(crm_account));