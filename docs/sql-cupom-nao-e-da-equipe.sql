-- Cupom marcado como "Não é da equipe" na janela de cupons para confirmar (sino dos administradores).
-- Só silencia o aviso para todos os administradores: não muda venda, ranking nem ficha de ninguém.
-- Pedir no chat do Lovable para rodar este SQL.
CREATE TABLE public.coupon_dismissals (
  code text PRIMARY KEY,
  decided_by uuid NOT NULL DEFAULT auth.uid(),
  decided_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.coupon_dismissals FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.coupon_dismissals TO authenticated;
GRANT ALL ON public.coupon_dismissals TO service_role;
ALTER TABLE public.coupon_dismissals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins leem cupons recusados" ON public.coupon_dismissals
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins recusam cupons" ON public.coupon_dismissals
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin') AND decided_by = auth.uid());
CREATE POLICY "Admins desfazem a recusa" ON public.coupon_dismissals
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Log: quem recusou ou desfez, com o código do cupom.
INSERT INTO public.auditoria_tabelas (tabela, modo, prefixo, categoria, tela, coluna_rotulo, coluna_id)
VALUES ('coupon_dismissals', 'linha', 'cupom.recusa', 'operacao', 'Cupons', 'code', '{code}')
ON CONFLICT (tabela) DO UPDATE SET modo = EXCLUDED.modo, prefixo = EXCLUDED.prefixo, categoria = EXCLUDED.categoria,
  tela = EXCLUDED.tela, coluna_rotulo = EXCLUDED.coluna_rotulo, coluna_id = EXCLUDED.coluna_id;
SELECT public.auditoria_ligar('coupon_dismissals');
