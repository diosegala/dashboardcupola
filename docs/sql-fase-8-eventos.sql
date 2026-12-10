-- Fase 8: vários eventos no mesmo painel. Rodar inteiro no editor SQL do Lovable.
-- Só cria tabelas e regras novas e ajusta as regras de leitura de vendas, metas e base própria.

-- 1. Eventos, acesso por usuário e integrações por evento
CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  start_date date,
  end_date date NOT NULL,
  sympla_event_id text,
  previous_event_slug text,
  paying_goal integer,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.event_users (
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  PRIMARY KEY (event_id, user_id)
);

-- Credenciais e IDs por evento (só administradores). Vazio = usa a conta geral da tela Integrações.
CREATE TABLE public.event_integrations (
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  integration_name text NOT NULL,
  credentials jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (event_id, integration_name)
);

ALTER TABLE public.goals ADD COLUMN event_id uuid REFERENCES public.events(id) ON DELETE CASCADE;

-- 2. Quem pode ver cada evento: administradores veem todos; os demais, os liberados para eles
CREATE OR REPLACE FUNCTION public.can_see_event(_event_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(auth.uid(), 'admin')
      OR EXISTS (SELECT 1 FROM public.event_users WHERE event_id = _event_id AND user_id = auth.uid())
$$;
REVOKE ALL ON FUNCTION public.can_see_event(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_see_event(uuid) TO authenticated;

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View allowed events" ON public.events
  FOR SELECT TO authenticated USING (public.can_see_event(id));
CREATE POLICY "Admins can manage events" ON public.events
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

ALTER TABLE public.event_users ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View own event access" ON public.event_users
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can manage event access" ON public.event_users
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

ALTER TABLE public.event_integrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage event integrations" ON public.event_integrations
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

REVOKE ALL ON public.events, public.event_users, public.event_integrations FROM anon;

-- 3. Vendas, metas e base própria: cada pessoa lê só os eventos liberados para ela
DROP POLICY IF EXISTS "Authenticated can view ticket_sales" ON public.ticket_sales;
CREATE POLICY "View ticket_sales of allowed events" ON public.ticket_sales
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (SELECT 1 FROM public.events e WHERE e.sympla_event_id = ticket_sales.event_id AND public.can_see_event(e.id))
  );

DROP POLICY IF EXISTS "Authenticated users can view goals" ON public.goals;
CREATE POLICY "View goals of allowed events" ON public.goals
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR event_id IS NULL OR public.can_see_event(event_id));

-- A base própria de um evento é lida por quem vê esse evento ou o evento seguinte (comparação).
-- Os dados completos dos participantes (CPF, WhatsApp etc.) ficam só para administradores.
DROP POLICY IF EXISTS "Authenticated can view event_history" ON public.event_history;
CREATE POLICY "View history of allowed events" ON public.event_history
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR (
      source_table <> 'ticket_sales_details'
      AND EXISTS (
        SELECT 1 FROM public.events e
        WHERE (e.slug = event_history.event_key OR e.previous_event_slug = event_history.event_key)
          AND public.can_see_event(e.id)
      )
    )
  );

-- Respostas do formulário: só de eventos que a pessoa pode ver
CREATE OR REPLACE FUNCTION public.get_form_answer_counts(p_event_id text)
RETURNS TABLE (question text, answer text, total bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT f->>'name', btrim(f->>'value'), count(*)
  FROM public.ticket_sales_details d
  JOIN public.ticket_sales t ON t.sympla_order_id = d.sympla_order_id
  CROSS JOIN LATERAL jsonb_array_elements(COALESCE(d.participant_data->'custom_form', '[]'::jsonb)) f
  WHERE auth.uid() IS NOT NULL
    AND t.event_id = p_event_id
    AND (
      public.has_role(auth.uid(), 'admin')
      OR EXISTS (SELECT 1 FROM public.events e WHERE e.sympla_event_id = p_event_id AND public.can_see_event(e.id))
    )
    AND lower(t.status) = 'approved'
    AND coalesce(btrim(f->>'value'), '') <> ''
    AND (f->>'name') !~* '(cpf|cnpj|\mrg\M|whats|telefone|celular|e-?mail|\mnome\M|termo|senha|endere|\mcep\M)'
  GROUP BY 1, 2
$$;

-- 4. Dados iniciais: Summit 2026 (encerrado) e Summit 2027 (atual, compara com 2026)
INSERT INTO public.events (slug, name, start_date, end_date, sympla_event_id, paying_goal)
VALUES ('summit-2026', 'CUPOLA Summit 2026', NULL, '2026-05-21',
        (SELECT credentials->>'event_id' FROM public.integrations WHERE name = 'sympla'), NULL);

INSERT INTO public.events (slug, name, start_date, end_date, previous_event_slug, paying_goal)
VALUES ('summit-2027', 'CUPOLA Summit 2027', '2027-05-19', '2027-05-21', 'summit-2026', 2000);

-- Metas que já existem são do Summit 2026
UPDATE public.goals SET event_id = (SELECT id FROM public.events WHERE slug = 'summit-2026') WHERE event_id IS NULL;

-- Grupo padrão de integrações em cada evento (sem credenciais próprias: usa a conta geral)
INSERT INTO public.event_integrations (event_id, integration_name)
SELECT e.id, i.name FROM public.events e CROSS JOIN public.integrations i
ON CONFLICT DO NOTHING;

-- Todos os usuários atuais continuam vendo os dois eventos
INSERT INTO public.event_users (event_id, user_id)
SELECT e.id, ur.user_id FROM public.events e CROSS JOIN public.user_roles ur
ON CONFLICT DO NOTHING;
