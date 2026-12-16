// Negócios faturados institucionais: a venda é real (conta em receita, ritmo e totais), mas vai para um canal
// próprio e não pontua no ranking nem no cupom de quem aparece como vendedora no Pipedrive.
// Chave: id do negócio no Pipedrive → canal das metas e nome que aparece no "i" do canal.
export const NEGOCIOS_INSTITUCIONAIS: Record<string, { canal: string; nome: string }> = {
  "38696": { canal: "Associações e Redes", nome: "UNA Imóveis Conectados" }, // 50 ingressos, Kariny
};

type Negocio = { source?: string | null; deal_id?: string | number | null; seller?: unknown; seller_name?: string | null };

export function canalDoNegocio(t: Negocio): string | null {
  if (t.source !== "pipedrive") return null;
  const doNegocio = t.deal_id == null ? null : NEGOCIOS_INSTITUCIONAIS[String(t.deal_id)]?.canal;
  if (doNegocio) return doNegocio;
  // Imobi Report (ou a campanha 100 Mais) no campo de vendedor é canal, não pessoa da equipe.
  return /^\s*imobi(?![a-z])|^\s*imobireport|^\s*(100|cem)\s*mais/i.test(String(t.seller ?? t.seller_name ?? "")) ? "Imobi Report" : null;
}

// Nomes dos negócios institucionais de um canal, para o "i" do card.
export function negociosDoCanal(canal: string): string[] {
  return Object.values(NEGOCIOS_INSTITUCIONAIS).filter((n) => n.canal === canal).map((n) => n.nome);
}

// Vendas institucionais ficam fora do ranking e dos cupons da equipe.
export const foraDoRankingPorNegocio = (t: Negocio) => canalDoNegocio(t) !== null;
