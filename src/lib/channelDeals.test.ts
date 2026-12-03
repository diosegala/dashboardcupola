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
