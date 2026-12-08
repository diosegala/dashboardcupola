// Negócios faturados institucionais: a venda é real (conta em receita, ritmo e totais), mas vai para um canal
// próprio e não pontua no ranking nem no cupom de quem aparece como vendedora no Pipedrive.
// Chave: id do negócio no Pipedrive → canal das metas.
export const CANAL_DO_NEGOCIO: Record<string, string> = {
  "38696": "Associações e Redes", // [SUM] UNA Imóveis Conectados (50 ingressos, Kariny)
};

type Negocio = { source?: string | null; deal_id?: string | number | null; seller?: unknown; seller_name?: string | null };

export function canalDoNegocio(t: Negocio): string | null {
  if (t.source !== "pipedrive") return null;
  const doNegocio = t.deal_id == null ? null : CANAL_DO_NEGOCIO[String(t.deal_id)];
  if (doNegocio) return doNegocio;
  // Imobi Report no campo de vendedor é canal, não pessoa da equipe.
  return /^\s*imobi(?![a-z])|^\s*imobireport/i.test(String(t.seller ?? t.seller_name ?? "")) ? "Imobi Report" : null;
}

// Vendas institucionais ficam fora do ranking e dos cupons da equipe.
export const foraDoRankingPorNegocio = (t: Negocio) => canalDoNegocio(t) !== null;
