// Negócios faturados institucionais: a venda é real (conta em receita, ritmo e totais), mas vai para um canal
// próprio e não pontua no ranking nem no cupom de quem aparece como vendedora no Pipedrive.
// Chave: id do negócio no Pipedrive → canal das metas.
export const CANAL_DO_NEGOCIO: Record<string, string> = {
  "38696": "Associações e Redes", // [SUM] UNA Imóveis Conectados (50 ingressos, Kariny)
};

export function canalDoNegocio(t: { source?: string | null; deal_id?: string | number | null }): string | null {
  if (t.source !== "pipedrive" || t.deal_id == null) return null;
  return CANAL_DO_NEGOCIO[String(t.deal_id)] ?? null;
}

// Vendas institucionais ficam fora do ranking e dos cupons da equipe.
export const foraDoRankingPorNegocio = (t: { source?: string | null; deal_id?: string | number | null }) => canalDoNegocio(t) !== null;
