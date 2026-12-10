-- Patrocínios, fase 1: tabelas do CRM (Pipedrive) e da configuração de patrocínio por evento.
-- Rodar inteiro no editor SQL do Lovable. Não apaga dados: só cria tabelas, colunas e regras novas
-- e troca a regra de leitura de "deals" (hoje todo mundo lê; passa a valer o acesso por evento).
-- Pressupõe que os SQLs da fase 8 (eventos) e do papel de equipe (is_seller) já foram rodados.
--
-- Ideia central: "conta" (crm_account) = o domínio da conta do Pipedrive (ex.: a parte antes de .pipedrive.com),
-- em minúsculas. Cada evento aponta para uma conta em sponsorship_config; quem vê o evento vê os dados da conta.
-- Os dados do CRM são gravados só pelas funções do servidor (que ignoram estas regras); a tela só lê.

-- 1. Ampliar tabelas que já existem -----------------------------------------------------------------------------

-- Metas: uma coluna para a cota (meta de cotas vendidas) e uma para o ano de recebimento (caixa do ano).
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS quota_key text,
  ADD COLUMN IF NOT EXISTS receipt_year integer;

-- Negócios: campos do Pipedrive que a página de patrocínio usa.
ALTER TABLE public.deals
  ADD COLUMN IF NOT EXISTS crm_account text,
  ADD COLUMN IF NOT EXISTS pipeline_pd_id bigint,
  ADD COLUMN IF NOT EXISTS org_pd_id bigint,
  ADD COLUMN IF NOT EXISTS org_name text,
  ADD COLUMN IF NOT EXISTS person_pd_id bigint,
  ADD COLUMN IF NOT EXISTS person_name text,
  ADD COLUMN IF NOT EXISTS owner_pd_id bigint,
  ADD COLUMN IF NOT EXISTS stage_changed_at timestamptz,
  ADD COLUMN IF NOT EXISTS expected_close_date date,
  ADD COLUMN IF NOT EXISTS probability numeric,
  ADD COLUMN IF NOT EXISTS lost_reason text,
  ADD COLUMN IF NOT EXISTS label_ids bigint[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS products_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS activities_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS next_activity_id bigint,
  ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS is_deleted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS updated_at_source timestamptz;

-- Os negócios antigos (se houver) pertencem à conta geral da tela Integrações.
UPDATE public.deals
SET crm_account = lower(btrim((SELECT credentials->>'domain' FROM public.integrations WHERE name = 'pipedrive')))
WHERE crm_account IS NULL;

-- O mesmo número de negócio pode existir em contas diferentes (outros clientes): a chave passa a ser conta + número.
ALTER TABLE public.deals DROP CONSTRAINT IF EXISTS deals_pipedrive_deal_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS deals_account_pd_id_key ON public.deals (crm_account, pipedrive_deal_id);
CREATE INDEX IF NOT EXISTS deals_account_pipeline_idx ON public.deals (crm_account, pipeline_pd_id, status);
CREATE INDEX IF NOT EXISTS deals_account_won_idx ON public.deals (crm_account, won_at);

-- 2. Catálogo e estrutura do CRM --------------------------------------------------------------------------------

CREATE TABLE public.crm_pipelines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crm_account text NOT NULL,
  pd_id bigint NOT NULL,
  name text NOT NULL,
  order_nr integer,
  is_active boolean NOT NULL DEFAULT true,
  is_deleted boolean NOT NULL DEFAULT false,
  synced_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (crm_account, pd_id)
);

CREATE TABLE public.crm_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crm_account text NOT NULL,
  pd_id bigint NOT NULL,
  pipeline_pd_id bigint NOT NULL,
  name text NOT NULL,
  order_nr integer,
  deal_probability numeric,            -- % da etapa no Pipedrive (nesta conta hoje é 100 em todas)
  days_to_rotten integer,             -- limite de dias na etapa; vazio = sem limite
  is_deleted boolean NOT NULL DEFAULT false,
  synced_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (crm_account, pd_id)
);

-- Produtos e variações no mesmo lugar: kind diz se a linha é um produto ou uma variação (parent_pd_id = produto).
CREATE TABLE public.crm_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crm_account text NOT NULL,
  kind text NOT NULL DEFAULT 'product' CHECK (kind IN ('product', 'variation')),
  pd_id bigint NOT NULL,
  parent_pd_id bigint,
  name text NOT NULL,
  code text,                          -- "Código" do produto no Pipedrive (nesta conta funciona como categoria)
  list_price numeric,                 -- preço de tabela (hoje R$ 0 nesta conta; a cota da configuração prevalece)
  currency text DEFAULT 'BRL',
  is_active boolean NOT NULL DEFAULT true,
  is_deleted boolean NOT NULL DEFAULT false,
  synced_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (crm_account, kind, pd_id)
);

CREATE TABLE public.crm_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crm_account text NOT NULL,
  pd_id bigint NOT NULL,
  name text,
  is_active boolean NOT NULL DEFAULT true,
  synced_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (crm_account, pd_id)
);

CREATE TABLE public.crm_organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crm_account text NOT NULL,
  pd_id bigint NOT NULL,
  name text,
  custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb,   -- segmento, documento, redes etc., pelo mapeamento de campos
  is_deleted boolean NOT NULL DEFAULT false,
  updated_at_source timestamptz,
  synced_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (crm_account, pd_id)
);

-- 3. Produtos, parcelas, leads e histórico de etapas dos negócios -----------------------------------------------

CREATE TABLE public.deal_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crm_account text NOT NULL,
  deal_id uuid NOT NULL REFERENCES public.deals(id) ON DELETE CASCADE,
  pd_id bigint NOT NULL,              -- número da linha de produto no negócio
  product_pd_id bigint,
  variation_pd_id bigint,
  name text,
  comments text,                      -- observação da linha: onde costuma estar o item de um adicional sem variação
  quantity numeric NOT NULL DEFAULT 1,
  item_price numeric NOT NULL DEFAULT 0,
  discount numeric NOT NULL DEFAULT 0,
  discount_type text,
  sum numeric NOT NULL DEFAULT 0,     -- valor da linha já com desconto; é o que entra na receita
  currency text DEFAULT 'BRL',
  is_enabled boolean NOT NULL DEFAULT true,   -- linha desativada fica fora da conta
  synced_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (crm_account, pd_id)
);
CREATE INDEX deal_products_deal_idx ON public.deal_products (deal_id);
CREATE INDEX deal_products_product_idx ON public.deal_products (crm_account, product_pd_id);

CREATE TABLE public.deal_installments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crm_account text NOT NULL,
  deal_id uuid NOT NULL REFERENCES public.deals(id) ON DELETE CASCADE,
  pd_id bigint NOT NULL,
  deal_product_pd_id bigint,          -- linha de produto a que a parcela pertence
  amount numeric NOT NULL DEFAULT 0,
  billing_date date,
  description text,
  synced_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (crm_account, pd_id)
);
CREATE INDEX deal_installments_deal_idx ON public.deal_installments (deal_id);
CREATE INDEX deal_installments_date_idx ON public.deal_installments (crm_account, billing_date);

CREATE TABLE public.crm_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crm_account text NOT NULL,
  pd_lead_id text NOT NULL,           -- o Pipedrive identifica leads por texto (uuid), não por número
  title text,
  org_pd_id bigint,
  org_name text,
  person_pd_id bigint,
  owner_pd_id bigint,
  owner_name text,
  label_ids text[] NOT NULL DEFAULT '{}',
  source_name text,
  is_archived boolean NOT NULL DEFAULT false,
  expected_close_date date,
  added_at timestamptz,
  updated_at_source timestamptz,
  custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  synced_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (crm_account, pd_lead_id)
);

-- Cada mudança de etapa (de, para, quando): o Pipedrive só entrega isso negócio a negócio, então o painel guarda.
CREATE TABLE public.deal_stage_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crm_account text NOT NULL,
  deal_id uuid NOT NULL REFERENCES public.deals(id) ON DELETE CASCADE,
  from_stage_pd_id bigint,
  to_stage_pd_id bigint NOT NULL,
  changed_at timestamptz NOT NULL,
  source text NOT NULL DEFAULT 'webhook' CHECK (source IN ('webhook', 'sync')),
  UNIQUE (deal_id, to_stage_pd_id, changed_at)
);
CREATE INDEX deal_stage_history_deal_idx ON public.deal_stage_history (deal_id, changed_at);

-- Onde a sincronização parou em cada conta (busca só o que mudou desde a última vez).
CREATE TABLE public.crm_sync_state (
  crm_account text PRIMARY KEY,
  last_started_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  cursors jsonb NOT NULL DEFAULT '{}'::jsonb,   -- ex.: {"deals": "2026-11-04T16:42:00Z", "leads": "..."}
  tokens_used_today integer NOT NULL DEFAULT 0,
  tokens_day date
);

-- 4. Configuração de patrocínio por evento e fila de pendências -------------------------------------------------

CREATE TABLE public.sponsorship_config (
  event_id uuid PRIMARY KEY REFERENCES public.events(id) ON DELETE CASCADE,
  crm_account text,                   -- conta do Pipedrive deste evento (o token fica em event_integrations/integrations)
  -- Janela de venda: a data do ganho decide a edição, porque o produto "X - Summit" serve para todas as edições.
  -- Um Summit vende desde o ano anterior, então as janelas de dois eventos podem se sobrepor.
  sales_window_start date,
  sales_window_end date,              -- vazio = último dia do evento
  sales_deadline date,                -- data limite de venda opcional para o ritmo necessário (vazio = abertura do evento)
  product_term text,                  -- termo que identifica os produtos do evento no nome (ex.: o nome do evento)
  pipelines jsonb NOT NULL DEFAULT '[]'::jsonb,        -- [{pipeline_pd_id, represents: "cota"|"varias_cotas"|"outro", quota_key}]
  stage_groups jsonb NOT NULL DEFAULT '{}'::jsonb,     -- {stage_pd_id: "lead"|"abordagem"|"reuniao"|"negociacao"}
  temperature_labels jsonb NOT NULL DEFAULT '{}'::jsonb, -- {frio: [label_id], morno: [...], quente: [...]}
  quotas jsonb NOT NULL DEFAULT '[]'::jsonb,           -- [{key, name, order, list_price, max_slots}]
  product_rules jsonb NOT NULL DEFAULT '[]'::jsonb,    -- [{product_pd_id, classification, quota_key, variation_as_item, confirmed_by, confirmed_at}]
  field_mapping jsonb NOT NULL DEFAULT '{}'::jsonb,    -- {informacao: {object: "deal"|"organization", field_key}}
  deliverables jsonb NOT NULL DEFAULT '[]'::jsonb,     -- [{key, name, days_before_event}]
  copied_from_event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sponsorship_config_account_idx ON public.sponsorship_config (crm_account);

-- Todo evento existente nasce com a configuração vazia, já apontando para a conta do Pipedrive (a do evento ou a geral).
INSERT INTO public.sponsorship_config (event_id, crm_account)
SELECT e.id,
       lower(btrim(COALESCE(NULLIF(btrim(ei.credentials->>'domain'), ''), i.credentials->>'domain')))
FROM public.events e
LEFT JOIN public.event_integrations ei ON ei.event_id = e.id AND ei.integration_name = 'pipedrive'
LEFT JOIN public.integrations i ON i.name = 'pipedrive'
ON CONFLICT (event_id) DO NOTHING;

-- Nada entra na conta calado: tudo o que a integração não souber encaixar vira uma linha aqui até alguém confirmar.
CREATE TABLE public.sponsorship_pending (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN (
    'produto_novo',            -- produto com o termo do evento e sem classificação
    'ganho_sem_produto',       -- negócio ganho na janela de venda e sem produto
    'etapa_nova',              -- etapa nova em funil vinculado ao evento
    'campo_sem_mapeamento',    -- informação da página sem campo correspondente no CRM
    'aberto_sem_produto',      -- negócio aberto sem produto em funil usado por mais de um evento
    'edicao_ambigua'           -- ganho em dias em que duas janelas de venda se sobrepõem
  )),
  ref_key text NOT NULL,       -- o que está pendente (id do produto, do negócio, da etapa ou chave do campo)
  deal_id uuid REFERENCES public.deals(id) ON DELETE CASCADE,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'confirmada', 'ignorada', 'resolvida')),
  resolution jsonb,
  resolved_by uuid REFERENCES auth.users(id),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, kind, ref_key)   -- a mesma pendência não se repete a cada sincronização
);
CREATE INDEX sponsorship_pending_open_idx ON public.sponsorship_pending (event_id, status);

-- 5. Acesso: admin edita, visualizador só lê o que é do evento dele, equipe de vendas não vê -----------------------

-- Quem pode ver uma conta do CRM: administradores e quem vê algum evento ligado àquela conta.
CREATE OR REPLACE FUNCTION public.can_see_crm_account(_account text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(auth.uid(), 'admin')
      OR EXISTS (
        SELECT 1 FROM public.sponsorship_config sc
        WHERE sc.crm_account = _account AND public.can_see_event(sc.event_id)
      )
$$;
REVOKE ALL ON FUNCTION public.can_see_crm_account(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_see_crm_account(text) TO authenticated;

-- Tabelas ligadas a uma conta do CRM
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'crm_pipelines', 'crm_stages', 'crm_products', 'crm_users', 'crm_organizations',
    'deal_products', 'deal_installments', 'crm_leads', 'deal_stage_history'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.can_see_crm_account(crm_account))', 'View ' || t || ' of allowed accounts', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.has_role(auth.uid(), ''admin'')) WITH CHECK (public.has_role(auth.uid(), ''admin''))', 'Admins can manage ' || t, t);
    EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated USING (NOT public.is_seller())', 'Sellers cannot read ' || t, t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
  END LOOP;
END $$;

-- Negócios: sai a leitura aberta a todos; entra a leitura por conta (a regra da equipe de vendas já existe).
DROP POLICY IF EXISTS "Authenticated can view deals" ON public.deals;
CREATE POLICY "View deals of allowed accounts" ON public.deals
  FOR SELECT TO authenticated USING (public.can_see_crm_account(crm_account));
DROP POLICY IF EXISTS "Admins can manage deals" ON public.deals;
CREATE POLICY "Admins can manage deals" ON public.deals
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Estado da sincronização: só administradores.
ALTER TABLE public.crm_sync_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage crm_sync_state" ON public.crm_sync_state
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
REVOKE ALL ON public.crm_sync_state FROM anon;

-- Configuração e pendências: ligadas ao evento.
ALTER TABLE public.sponsorship_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View sponsorship_config of allowed events" ON public.sponsorship_config
  FOR SELECT TO authenticated USING (public.can_see_event(event_id));
CREATE POLICY "Admins can manage sponsorship_config" ON public.sponsorship_config
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Sellers cannot read sponsorship_config" ON public.sponsorship_config
  AS RESTRICTIVE FOR SELECT TO authenticated USING (NOT public.is_seller());

ALTER TABLE public.sponsorship_pending ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View sponsorship_pending of allowed events" ON public.sponsorship_pending
  FOR SELECT TO authenticated USING (public.can_see_event(event_id));
CREATE POLICY "Admins can manage sponsorship_pending" ON public.sponsorship_pending
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Sellers cannot read sponsorship_pending" ON public.sponsorship_pending
  AS RESTRICTIVE FOR SELECT TO authenticated USING (NOT public.is_seller());

REVOKE ALL ON public.sponsorship_config, public.sponsorship_pending FROM anon;
