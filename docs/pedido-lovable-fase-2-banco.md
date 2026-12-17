# Pedido ao Lovable: fase 2 (banco)

Para colar no chat do Lovable quando houver créditos. Nada aqui muda o que já existe; são acréscimos.
Regra que guia tudo: o mesmo número para todos os papéis; o papel só decide o que aparece.

## 1. Parâmetros do evento legíveis por quem vê o evento

Hoje os parâmetros do evento (nome, sigla, produto de ingresso, conta e funis do Pipedrive) ficam em
`sponsorship_config`, que vendedores não leem. O painel usa o padrão do Summit para eles; dá o mesmo número hoje,
mas pode divergir num evento configurado de outro jeito.

Pedido: criar a função abaixo (só leitura, sem dados pessoais nem valores).

```sql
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
```

Depois disso, o painel passa a ler os parâmetros por essa função para todos os papéis.

## 2. Conferir o que o visualizador lê nas tabelas do CRM

A tela Patrocínios lê `deals`, `deal_products`, `deal_installments`, `crm_products`, `crm_stages`, `crm_users`,
`crm_organizations`, `crm_sync_state` e `deal_product_value_history`. As regras de acesso dessas tabelas não estão
no repositório. Pedido: rodar e devolver o resultado (só leitura).

```sql
select tablename, policyname, permissive, roles, cmd, qual
from pg_policies
where schemaname = 'public'
  and tablename in ('deals','deal_products','deal_installments','crm_products','crm_stages','crm_users',
                    'crm_organizations','crm_sync_state','deal_product_value_history','coupon_people')
order by tablename, policyname;
```

Se o visualizador não puder ler alguma delas para os eventos a que tem acesso, ajustar a regra para
`can_see_event` do evento ligado à conta, como já é em `sponsorship_config`.

## 3. Dados do site (GA4) por evento

`site_analytics` e `ga4_events` guardam só por data, sem dizer a que evento pertencem. Com dois eventos ao mesmo
tempo não há como separar. Pedido: na sincronização do GA4, gravar também a página (`page_path`) ou o
`hostname` de cada linha, para o painel filtrar pela página de cada evento (o endereço fica em
Configurações › Eventos › Sistemas).
