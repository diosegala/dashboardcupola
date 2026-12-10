-- Análise do Desconto médio (CUPOLA Summit 2027). SOMENTE LEITURA: nenhum comando altera dados.
-- Colar no chat do Lovable pedindo: "Rode estas consultas de leitura e me devolva o resultado de cada uma, sem alterar nada."

-- 0. Evento usado (confira se é o Summit 2027)
select id, sympla_event_id, name, slug, presale_price from events where name ilike '%2027%';

-- 1. Vendas da Sympla por UTM e cupom (base da classificação de canal)
select coalesce(lower(utm_source),'(sem)') as utm_source, coalesce(lower(utm_medium),'(sem)') as utm_medium,
       count(*) filter (where coupon_code is not null) as com_cupom, count(*) as ingressos, sum(total_price) as valor_liquido
from ticket_sales
where event_id in (select id::text from events where name ilike '%2027%' union select sympla_event_id::text from events where name ilike '%2027%') and total_price > 0
group by 1, 2 order by ingressos desc;

-- 2. Faturados do Pipedrive por vendedor (Letícia Bello = BDR; demais = Equipe CUPOLA)
select owner_name, count(*) as negocios_ganhos, sum(value) as valor
from deals
where status = 'won' and coalesce(is_deleted, false) = false
group by 1 order by negocios_ganhos desc;

-- 3. Cupons de 100%: nome e quantidade
select coupon_code, count(*) as ingressos, sum(total_price) as valor
from ticket_sales
where event_id in (select id::text from events where name ilike '%2027%' union select sympla_event_id::text from events where name ilike '%2027%')
  and (coupon_code ilike '%100%' or coupon_code ilike 'FATURADO%' or total_price = 0)
group by 1 order by ingressos desc;

-- 4. Valor do comprador x valor líquido por ingresso pago (testa o risco da API antiga da Sympla)
--    Se "valor_comprador" = "valor_liquido" em ingressos pagos, o comprador ficou gravado como líquido.
select (d.participant_data->>'ticket_sale_price') is not null as tem_sale_price,
       (d.participant_data->>'ticket_net_value')  is not null as tem_net_value,
       count(*) as ingressos,
       count(*) filter (where abs((d.participant_data->>'ticket_sale_price')::numeric - t.total_price) < 0.05) as comprador_igual_liquido,
       round(avg(1 - t.total_price / nullif((d.participant_data->>'ticket_sale_price')::numeric, 0)), 4) as taxa_media
from ticket_sales t
join ticket_sales_details d on d.sympla_order_id = t.sympla_order_id
where t.event_id in (select id::text from events where name ilike '%2027%' union select sympla_event_id::text from events where name ilike '%2027%') and t.total_price > 0
group by 1, 2;

-- 5. Amostra por produto: valor do comprador mais comum frente ao líquido
select t.ticket_type, (d.participant_data->>'ticket_sale_price')::numeric as valor_comprador, t.total_price as valor_liquido, count(*) as ingressos
from ticket_sales t
join ticket_sales_details d on d.sympla_order_id = t.sympla_order_id
where t.event_id in (select id::text from events where name ilike '%2027%' union select sympla_event_id::text from events where name ilike '%2027%') and t.total_price > 0 and t.coupon_code is null
group by 1, 2, 3 order by 1, ingressos desc;
