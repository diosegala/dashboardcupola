import { beforeEach, describe, expect, it } from "vitest";
import { parseCoupon, setCouponPeople } from "@/lib/coupons";
import { canalDe, fontesDoCanal } from "@/lib/salesChannel";
import { buildTeamRanking } from "@/components/dashboard/TeamRanking";
import type { Ticket } from "@/hooks/useCommercialMetrics";

const v = (extra: Partial<Ticket> = {}): Ticket =>
  ({ source: "sympla", quantity: 1, total_price: 800, unit_price: 800, ticket_type: "Lote 2 | Ingresso Padrão", sold_at: "2026-12-02T13:00:00Z", status: "approved", coupon_code: null, ...extra }) as Ticket;
const nomes = (lista: Ticket[]) => buildTeamRanking(lista, [], []).lotes.flatMap((l) => l.ranking.map((p) => p.nome));

beforeEach(() => setCouponPeople([]));

describe("Imobi é canal, não equipe", () => {
  it.each(["5.00% - IMOBI5", "5.00% - IMOBIREPORT5", "10.00% - IMOBI10", "5.00% - IMOBI REPORT"])("%s conta em Imobi Report e fica fora do ranking", (coupon_code) => {
    const t = v({ coupon_code });
    expect(parseCoupon(coupon_code)?.group).toBe("parceiro");
    expect(canalDe(t)).toBe("Imobi Report");
    expect(canalDe({ ...t, sponsor_coupon: true })).toBe("Imobi Report");
    expect(nomes([t, v({ coupon_code: "5.00% - KARINY5" })])).toEqual(["Kariny"]);
  });
  it("continua fora mesmo se alguém cadastrar a Imobi em Cupons e vendedores", () => {
    setCouponPeople([{ name: "Imobi", codes: ["IMOBI5"], sellerNames: ["Imobi"], outsideRanking: false }]);
    expect(nomes([v({ coupon_code: "5.00% - IMOBI5" }), v({ source: "pipedrive", seller: "IMOBI REPORT", seller_name: "Imobi" })])).toEqual([]);
  });
  it("faturado com a Imobi como vendedor vai para Imobi Report", () => expect(canalDe(v({ source: "pipedrive", seller: "IMOBI REPORT", seller_name: "Imobi" }))).toBe("Imobi Report"));
  it("imobiliária não é Imobi", () => {
    expect(canalDe(v({ coupon_code: "40.00% - IMOBILIARIAX40", sponsor_coupon: true }))).toBe("Patrocinadores");
    expect(canalDe(v({ source: "pipedrive", seller: "Imobiliária X" }))).toBe("Equipe CUPOLA");
  });
  it("link da Imobi conta; link de empresa com imobi no nome, não", () => {
    expect(canalDe(v({ utm_source: "imobireport", utm_medium: "educacao" }))).toBe("Imobi Report");
    expect(canalDe(v({ utm_source: "conexaoimobi", utm_medium: "isabelle" }))).toBe("Atendimento Educação");
    expect(canalDe(v({ utm_source: "imobiliariax", utm_medium: "parceria" }))).toBe("Sem canal identificado");
  });
  it.each(["10.00% - 100MAIS", "15.00% - 100MAIS15", "5.00% - 100 MAIS5", "10.00% - CEMMAIS10"])("%s (campanha da Imobi) conta em Imobi Report, fora do ranking e como cupom de parceiro", (coupon_code) => {
    const t = v({ coupon_code });
    expect(parseCoupon(coupon_code)?.group).toBe("parceiro");
    expect(canalDe(t)).toBe("Imobi Report");
    expect(canalDe({ ...t, sponsor_coupon: true })).toBe("Imobi Report");
    expect(nomes([t, v({ coupon_code: "5.00% - KARINY5" })])).toEqual(["Kariny"]);
  });
  it("100MAIS segue fora do ranking mesmo cadastrado em Cupons e vendedores", () => {
    setCouponPeople([{ name: "100 Mais", codes: ["100MAIS"], sellerNames: ["100 Mais"], outsideRanking: false }]);
    expect(parseCoupon("10.00% - 100MAIS")?.group).toBe("parceiro");
    expect(nomes([v({ coupon_code: "10.00% - 100MAIS" }), v({ source: "pipedrive", seller: "100 MAIS", seller_name: "100 Mais" })])).toEqual([]);
  });
  it("link e faturado do 100 Mais vão para Imobi Report", () => {
    expect(canalDe(v({ utm_source: "100mais", utm_medium: "email" }))).toBe("Imobi Report");
    expect(canalDe(v({ utm_source: "instagram", utm_medium: "cem-mais" }))).toBe("Imobi Report");
    expect(canalDe(v({ source: "pipedrive", seller: "100 Mais" }))).toBe("Imobi Report");
  });
  it("o i dos canais lista o que entra em cada um", () => {
    expect(fontesDoCanal("Imobi Report")).toMatch(/100MAIS/);
    expect(fontesDoCanal("Imobi Report")).toMatch(/IMOBI5/);
    expect(fontesDoCanal("Associações e Redes")).toMatch(/UNA Imóveis Conectados/);
    expect(fontesDoCanal("Instagram Rodrigo")).toBeNull();
  });
  it("o link segue valendo antes do cupom", () => expect(canalDe(v({ coupon_code: "5.00% - IMOBI5", utm_source: "linkedin", utm_medium: "bdr" }))).toBe("BDR"));
});
