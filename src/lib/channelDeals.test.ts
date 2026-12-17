import { beforeEach, describe, expect, it } from "vitest";
import { setCouponPeople } from "@/lib/coupons";
import { canalDe, metaDoCanal, vendasPorCanal } from "@/lib/salesChannel";
import { buildTeamRanking } from "@/components/dashboard/TeamRanking";
import { batchOf } from "@/lib/batches";
import type { Ticket } from "@/hooks/useCommercialMetrics";

const faturado = (extra: Partial<Ticket> = {}): Ticket =>
  ({ source: "pipedrive", quantity: 1, total_price: 800, unit_price: 800, ticket_type: "Lote 2 | Ingresso Padrão", sold_at: "2026-12-02T13:29:36Z", status: "approved", seller: "KARINY MARTINS", seller_name: "Kariny", coupon_code: null, ...extra }) as Ticket;

beforeEach(() => setCouponPeople([{ name: "Kariny", codes: ["KARINY5"], sellerNames: ["Kariny"], outsideRanking: false }]));

describe("venda institucional da UNA (#38696)", () => {
  const una = faturado({ deal_id: "38696", quantity: 50, total_price: 40369 });
  const goals = [{ metric_key: "channel_sales", quota_key: "Associações e Redes", ticket_type: "Lote 2", target_value: 50 }];

  it("vai para Associações e Redes e bate a meta de 50", () => {
    expect(canalDe(una)).toBe("Associações e Redes");
    const canais = vendasPorCanal([una], goals);
    expect(canais.find((c) => c.label === "Associações e Redes")?.value).toBe(50);
    expect(canais.find((c) => c.label === "Equipe CUPOLA")?.value).toBe(0);
    expect(metaDoCanal(goals, "Associações e Redes", "Lote 2", batchOf)).toBe(50);
  });

  it("não pontua no ranking da Kariny; outros faturados dela seguem contando", () => {
    const outro = faturado({ deal_id: "38045", quantity: 7 });
    const r = buildTeamRanking([una, outro], [], []);
    const kariny = r.lotes.flatMap((l) => l.ranking).find((v) => v.nome.toLowerCase().includes("kariny"));
    expect(kariny?.vendas).toBe(7);
  });
});

describe("cupom institucional da Netimóveis (NETIMOVEIS20)", () => {
  const sympla = (extra: Partial<Ticket> = {}): Ticket =>
    ({ source: "sympla", quantity: 1, total_price: 1753.31, ticket_type: "Lote 2 | VIP (dias 20 e 21)", sold_at: "2026-12-17T15:52:07Z", status: "APPROVED", coupon_code: "20.00% - NETIMOVEIS20", ...extra }) as Ticket;

  it("vai para Associações e Redes com ou sem o link de parceria", () => {
    expect(canalDe(sympla())).toBe("Associações e Redes");
    expect(canalDe(sympla({ utm_source: "netimoveis20", utm_medium: "isabelle" }))).toBe("Associações e Redes");
    expect(canalDe(sympla({ coupon_code: "10.00% - NETIMOVEIS" }))).toBe("Associações e Redes");
  });

  it("outros cupons e o link de parceria sem cupom seguem como antes", () => {
    expect(canalDe(sympla({ coupon_code: "10.00% - NETIMOVEISX" }))).not.toBe("Associações e Redes");
    expect(canalDe(sympla({ coupon_code: null, utm_medium: "isabelle" }))).toBe("Atendimento Educação");
  });
});

describe("i de Associações e Redes", () => {
  it("lista todos os cupons da rede usados nas vendas, inclusive novos", async () => {
    const { fontesDoCanal } = await import("@/lib/salesChannel");
    const v = (coupon_code: string) => ({ source: "sympla", coupon_code }) as Ticket;
    const texto = fontesDoCanal("Associações e Redes", [v("20.00% - NETIMOVEIS20"), v("30.00% - NETIMOVEIS30"), v("20.00% - NETIMOVEIS20"), v("5.00% - KARINY5")]);
    expect(texto).toContain("UNA Imóveis Conectados");
    expect(texto).toContain("Cupons da Netimóveis (NETIMOVEIS20, NETIMOVEIS30)");
  });

  it("qualquer link perde para o cupom da rede", () => {
    const t = { source: "sympla", coupon_code: "20.00% - NETIMOVEIS20", utm_source: "facebook", utm_medium: "cpc" } as Ticket;
    expect(canalDe(t)).toBe("Associações e Redes");
  });
});
