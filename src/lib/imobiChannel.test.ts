import { beforeEach, describe, expect, it } from "vitest";
import { parseCoupon, setCouponPeople } from "@/lib/coupons";
import { canalDe } from "@/lib/salesChannel";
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
    expect(canalDe(v({ utm_source: "conexaoimobi", utm_medium: "isabelle" }))).toBe("Sem canal identificado");
    expect(canalDe(v({ utm_source: "imobiliariax", utm_medium: "isabelle" }))).toBe("Sem canal identificado");
  });
  it("o link segue valendo antes do cupom", () => expect(canalDe(v({ coupon_code: "5.00% - IMOBI5", utm_source: "linkedin", utm_medium: "bdr" }))).toBe("BDR"));
});
