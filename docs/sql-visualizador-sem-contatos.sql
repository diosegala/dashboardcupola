-- Visualizador vê os mesmos números do administrador, sem contatos dos compradores.
-- Pedir no chat do Lovable para aplicar este SQL. Antes de trocar get_buyer_rows, comparar com a definição
-- atual no banco (pg_get_functiondef) e manter qualquer ajuste feito depois de docs/sql-papel-equipe.sql.
--
-- Regra: e-mail, telefone e CPF dos compradores continuam só para administradores. Visualizador e equipe recebem
-- esses dados como chaves secretas (servem para juntar a mesma pessoa entre eventos, sem mostrar o contato).
-- Nada aqui grava ou apaga dados; só funções de leitura.

-- 1. Lista de compradores (equipe e visualizador): passa a trazer o valor pago do ingresso e o CPF como chave.
--    Com isso a tela Compradores do visualizador junta as mesmas pessoas que a do administrador
--    e o ranking de empresas sabe quem pagou.
CREATE OR REPLACE FUNCTION public.get_buyer_rows(p_slug text)
RETURNS TABLE (sympla_order_id text, participant_data jsonb, order_data jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_sympla text;
BEGIN
  IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(), 'admin') OR public.is_seller() OR public.has_role(auth.uid(), 'viewer')) THEN
    RETURN;
  END IF;
  -- Quem não é admin lê o evento liberado e qualquer evento CUPOLA que terminou antes dele (para a recorrência).
  IF NOT public.has_role(auth.uid(), 'admin') AND NOT EXISTS (
    SELECT 1 FROM public.events alvo
    JOIN public.events e ON public.can_see_event(e.id) AND e.end_date >= alvo.end_date
    WHERE alvo.slug = p_slug
  ) THEN
    RETURN;
  END IF;

  SELECT e.sympla_event_id INTO v_sympla FROM public.events e WHERE e.slug = p_slug;

  RETURN QUERY
  WITH brutos AS (
    SELECT h.data->>'sympla_order_id' AS oid, h.data->'participant_data' AS p, h.data->'order_data' AS o, 1 AS prioridade
    FROM public.event_history h
    WHERE h.event_key = p_slug AND h.source_table = 'ticket_sales_details'
    UNION ALL
    SELECT d.sympla_order_id, d.participant_data::jsonb, d.order_data::jsonb, 0
    FROM public.ticket_sales_details d
    WHERE v_sympla IS NOT NULL
      AND (d.participant_data->>'event_id' = v_sympla OR d.order_data->>'event_id' = v_sympla)
  ),
  unicos AS (
    SELECT DISTINCT ON (oid) * FROM brutos WHERE oid IS NOT NULL ORDER BY oid, prioridade
  ),
  cupons AS (
    SELECT DISTINCT ON (oid) oid, cupom FROM (
      SELECT ts.sympla_order_id AS oid, ts.coupon_code AS cupom, 0 AS prioridade
      FROM public.ticket_sales ts
      WHERE v_sympla IS NOT NULL AND ts.event_id = v_sympla AND ts.coupon_code IS NOT NULL
      UNION ALL
      SELECT h.data->>'sympla_order_id', h.data->>'coupon_code', 1
      FROM public.event_history h
      WHERE h.event_key = p_slug AND h.source_table = 'ticket_sales' AND h.data->>'coupon_code' IS NOT NULL
    ) c ORDER BY oid, prioridade
  )
  SELECT
    u.oid,
    CASE WHEN u.p IS NULL OR jsonb_typeof(u.p) <> 'object' THEN NULL ELSE jsonb_build_object(
      'coupon', c.cupom,
      'first_name', u.p->'first_name',
      'last_name', u.p->'last_name',
      'email', public.contact_key('e', u.p->>'email'),
      'order_id', u.p->'order_id',
      'order_status', u.p->'order_status',
      'ticket_sale_price', u.p->'ticket_sale_price',
      'custom_form', COALESCE((
        SELECT jsonb_agg(
          CASE
            WHEN (f->>'name') ~* '(whats|telefone|celular)'
              THEN jsonb_build_object('name', f->'name', 'value', public.contact_key('p', f->>'value'))
            -- CPF vira chave; CNPJ (empresa) segue como está.
            WHEN (f->>'name') ~* '(cpf|cnpj)' AND length(regexp_replace(COALESCE(f->>'value', ''), '\D', '', 'g')) = 11
              THEN jsonb_build_object('name', f->'name', 'value', public.contact_key('c', f->>'value'))
            ELSE f
          END
        )
        FROM jsonb_array_elements(COALESCE(u.p->'custom_form', '[]'::jsonb)) f
        WHERE (f->>'name') ~* '(whats|telefone|celular|^empresa$|nome da empresa)'
           OR ((f->>'name') ~* '(cpf|cnpj)' AND length(regexp_replace(COALESCE(f->>'value', ''), '\D', '', 'g')) IN (11, 14))
      ), '[]'::jsonb)
    ) END,
    CASE WHEN u.o IS NULL OR jsonb_typeof(u.o) <> 'object' THEN NULL ELSE jsonb_build_object(
      'id', u.o->'id',
      'buyer_first_name', u.o->'buyer_first_name',
      'buyer_last_name', u.o->'buyer_last_name',
      'buyer_email', public.contact_key('e', u.o->>'buyer_email'),
      'order_status', u.o->'order_status',
      'order_date', u.o->'order_date',
      'invoice_info', jsonb_build_object(
        'client_name', u.o->'invoice_info'->'client_name',
        'doc_number', CASE length(regexp_replace(COALESCE(u.o->'invoice_info'->>'doc_number', ''), '\D', '', 'g'))
                        WHEN 14 THEN u.o->'invoice_info'->'doc_number'
                        WHEN 11 THEN to_jsonb(public.contact_key('c', u.o->'invoice_info'->>'doc_number'))
                      END
      )
    ) END
  FROM unicos u
  LEFT JOIN cupons c ON c.oid = u.oid;
END;
$$;
REVOKE ALL ON FUNCTION public.get_buyer_rows(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_buyer_rows(text) TO authenticated;

-- Eventos da lista de compradores: também para o visualizador (mantém o que já vale para admin e equipe).
CREATE OR REPLACE FUNCTION public.get_buyer_events(p_slug text)
RETURNS TABLE (slug text, name text, end_date date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.slug, e.name, e.end_date
  FROM public.events alvo
  JOIN public.events e ON e.end_date <= alvo.end_date
  WHERE alvo.slug = p_slug
    AND auth.uid() IS NOT NULL
    AND (public.has_role(auth.uid(), 'admin')
         OR ((public.is_seller() OR public.has_role(auth.uid(), 'viewer')) AND public.can_see_event(alvo.id)))
  ORDER BY e.end_date
$$;
REVOKE ALL ON FUNCTION public.get_buyer_events(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_buyer_events(text) TO authenticated;

-- 2. Card de Visitas (tela Comercial): respostas do formulário dos pedidos com visita, sem campos de contato.
CREATE OR REPLACE FUNCTION public.get_visit_forms(p_order_ids text[])
RETURNS TABLE (sympla_order_id text, custom_form jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT d.sympla_order_id,
         COALESCE((
           SELECT jsonb_agg(f)
           FROM jsonb_array_elements(COALESCE(d.participant_data->'custom_form', '[]'::jsonb)) f
           WHERE (f->>'name') !~* '(cpf|cnpj|\mrg\M|whats|telefone|celular|e-?mail|\mnome\M|termo|senha|endere|\mcep\M)'
         ), '[]'::jsonb)
  FROM public.ticket_sales_details d
  WHERE auth.uid() IS NOT NULL
    AND d.sympla_order_id = ANY (p_order_ids)
    AND (
      public.has_role(auth.uid(), 'admin')
      OR (public.has_role(auth.uid(), 'viewer') AND EXISTS (
        SELECT 1 FROM public.events e
        WHERE e.sympla_event_id = COALESCE(d.participant_data->>'event_id', d.order_data->>'event_id')
          AND public.can_see_event(e.id)
      ))
    )
$$;
REVOKE ALL ON FUNCTION public.get_visit_forms(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_visit_forms(text[]) TO authenticated;

-- 3. Extrato de vendas (tela Comercial): pedidos da Sympla sem ingresso (pendentes, cancelados), sem contatos.
CREATE OR REPLACE FUNCTION public.get_pending_orders(p_event_id text)
RETURNS TABLE (order_data jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
           'id', d.order_data->'id',
           'order_status', d.order_data->'order_status',
           'status', d.order_data->'status',
           'order_date', d.order_data->'order_date',
           'created_at', d.order_data->'created_at',
           'order_total_sale_price', d.order_data->'order_total_sale_price',
           'order_total_net_value', d.order_data->'order_total_net_value',
           'buyer_first_name', d.order_data->'buyer_first_name',
           'buyer_last_name', d.order_data->'buyer_last_name',
           'discount_code', d.order_data->'discount_code',
           'transaction_type', d.order_data->'transaction_type'
         )
  FROM public.ticket_sales_details d
  WHERE auth.uid() IS NOT NULL
    AND d.sympla_order_id LIKE 'pedido-%'
    AND d.order_data->>'event_id' = p_event_id
    AND (
      public.has_role(auth.uid(), 'admin')
      OR (public.has_role(auth.uid(), 'viewer') AND EXISTS (
        SELECT 1 FROM public.events e WHERE e.sympla_event_id = p_event_id AND public.can_see_event(e.id)
      ))
    )
  LIMIT 1000
$$;
REVOKE ALL ON FUNCTION public.get_pending_orders(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_pending_orders(text) TO authenticated;
