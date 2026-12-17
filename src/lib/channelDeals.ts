import { parseCoupon } from "@/lib/coupons";

// Negócios faturados institucionais: a venda é real (conta em receita, ritmo e totais), mas vai para um canal
// próprio e não pontua no ranking nem no cupom de quem aparece como vendedora no Pipedrive.
// Chave: id do negócio no Pipedrive → canal das metas e nome que aparece no "i" do canal.
export const NEGOCIOS_INSTITUCIONAIS: Record<string, { canal: string; nome: string }> = {
  "38696": { canal: "Associações e Redes", nome: "UNA Imóveis Conectados" }, // 50 ingressos, Kariny
};

// Cupons institucionais na Sympla: o mesmo tratamento dos negócios acima, pelo cupom da rede ou associação.
// Chave: cupom sem o número do desconto (NETIMOVEIS vale para NETIMOVEIS, NETIMOVEIS20…). Ganha de qualquer link
// (UTM de anúncio, rede social, parceria como "isabelle"…), porque a venda é da rede.
export const CUPONS_INSTITUCIONAIS: Record<string, { canal: string; nome: string }> = {
  NETIMOVEIS: { canal: "Associações e Redes", nome: "Netimóveis" }, // NETIMOVEIS20, dez/2026
};

export function canalDoCupomInstitucional(t: { source?: string | null; coupon_code?: string | null }): string | null {
  if (t.source === "pipedrive") return null;
  const raiz = parseCoupon(t.coupon_code)?.code.replace(/\d+$/, "");
  return raiz ? CUPONS_INSTITUCIONAIS[raiz]?.canal ?? null : null;
}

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

// Cupons institucionais de um canal, para o "i" do card: cada rede com todos os cupons dela usados nas vendas do
// evento (um cupom novo, como NETIMOVEIS30, entra sozinho). Sem venda ainda, mostra a raiz do cupom.
export function cuponsDoCanal(canal: string, vendas: { coupon_code?: string | null; source?: string | null }[] = []): string[] {
  return Object.entries(CUPONS_INSTITUCIONAIS)
    .filter(([, n]) => n.canal === canal)
    .map(([raiz, n]) => {
      const usados = [...new Set(vendas.filter((t) => t.source !== "pipedrive").map((t) => parseCoupon(t.coupon_code)?.code).filter((c): c is string => !!c && c.replace(/\d+$/, "") === raiz))].sort();
      return `Cupons da ${n.nome} (${usados.length ? usados.join(", ") : `${raiz}…`}), por qualquer link`;
    });
}

// Vendas institucionais ficam fora do ranking e dos cupons da equipe.
export const foraDoRankingPorNegocio = (t: Negocio) => canalDoNegocio(t) !== null;
