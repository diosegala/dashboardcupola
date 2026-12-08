import { beforeEach, describe, expect, it } from "vitest";
import { setCouponPeople } from "@/lib/coupons";
import { canalDe, cupomDePatrocinador, metaDoCanal, vendasPorCanal } from "@/lib/salesChannel";
import { splitTickets, type Ticket } from "@/hooks/useCommercialMetrics";
import { batchOf } from "@/lib/batches";

const v = (extra: Partial<Ticket> = {}): Ticket =>
  ({ coupon_code: null, quantity: 1, total_price: 100, unit_price: 100, ticket_type: "Lote 0 | Ingresso Padrão", sold_at: "2026-11-01T12:00:00Z", status: "approved", source: "sympla", ...extra }) as Ticket;

beforeEach(() => {
  setCouponPeople([
    { name: "Leticia B", codes: ["LETICIAC5", "LETICIA10", "LETICIA15"], sellerNames: ["Leticia Bello"], outsideRanking: true },
    { name: "Kariny", codes: ["KARINY5"], sellerNames: ["Kariny"], outsideRanking: false },
  ]);
});

describe("canal de venda", () => {
  it("link com bdr e cupom da equipe → BDR", () => expect(canalDe(v({ utm_source: "linkedin", utm_medium: "bdr", coupon_code: "5.00% - KARINY5" }))).toBe("BDR"));
  it("UTM tem prioridade sobre o cupom", () => expect(canalDe(v({ utm_source: "rd-station", utm_medium: "email", coupon_code: "5.00% - KARINY5" }))).toBe("E-mail marketing"));
  it("LETICIA10 sem link → BDR", () => expect(canalDe(v({ coupon_code: "10.00% - LETICIA10" }))).toBe("BDR"));
  it("LETICIAA5 sem link → Equipe CUPOLA", () => expect(canalDe(v({ coupon_code: "5.00% - LETICIAA5" }))).toBe("Equipe CUPOLA"));
  it("cupom marcado como de patrocinador sem link → Patrocinadores", () => expect(canalDe(v({ coupon_code: "40.00% - MAXIMIZA40", sponsor_coupon: true }))).toBe("Patrocinadores"));
  it("UTM tem prioridade sobre cupom de patrocinador", () => expect(canalDe(v({ utm_source: "rd-station", utm_medium: "email", coupon_code: "MAXIMIZA40", sponsor_coupon: true }))).toBe("E-mail marketing"));
  it("nome da empresa patrocinadora vira cupom", () => {
    expect(cupomDePatrocinador("40.00% - MAXIMIZA40", ["Maximiza Imóveis Ltda"])).toBe(true);
    expect(cupomDePatrocinador("40.00% - MAXIMIZA40", ["Outra Empresa"])).toBe(false);
    expect(cupomDePatrocinador("5.00% - KARINY5", ["Kariny Imóveis"])).toBe(false);
  });
  it("link de parceria marcado com isabelle → Atendimento Educação, salvo cupom com dono", () => {
    expect(canalDe(v({ utm_source: "valedominho", utm_medium: "isabelle", coupon_code: "R$ 182.10 - VALEDOMINHO" }))).toBe("Atendimento Educação");
    expect(canalDe(v({ coupon_code: "R$ 182.10 - VALEDOMINHO" }))).toBe("Atendimento Educação");
    expect(canalDe(v({ utm_source: "metaimoveis", utm_medium: "isabelle", coupon_code: "R$ 100.00 - METAIMOVEIS" }))).toBe("Atendimento Educação");
    expect(canalDe(v({ utm_source: "outra", utm_medium: "isabelle", coupon_code: "5.00% - KARINY5" }))).toBe("Equipe CUPOLA");
    expect(canalDe(v({ utm_source: "outra", utm_medium: "isabelle", coupon_code: "MAXIMIZA40", sponsor_coupon: true }))).toBe("Patrocinadores");
  });
  it("faturado da Bello → BDR", () => expect(canalDe(v({ source: "pipedrive", seller: "Leticia Bello" }))).toBe("BDR"));
  it("faturado de outro vendedor → Equipe CUPOLA", () => expect(canalDe(v({ source: "pipedrive", seller: "Kariny Silva" }))).toBe("Equipe CUPOLA"));
  it("sem link e sem cupom → Sem canal identificado", () => expect(canalDe(v())).toBe("Sem canal identificado"));
  it("venda cancelada fica fora e a soma bate com os pagantes", () => {
    const lista = [v({ utm_source: "instagram" }), v({ status: "cancelled", utm_source: "instagram" }), v(), v({ coupon_code: "5.00% - KARINY5" })];
    const pagantes = splitTickets(lista).paying;
    const canais = vendasPorCanal(pagantes);
    expect(canais.reduce((s, c) => s + c.value, 0)).toBe(3);
    expect(canais.find((c) => c.label === "Redes sociais")?.value).toBe(1);
  });
  it("meta do canal no lote; em Evento todo soma os lotes", () => {
    const goals = [{ metric_key: "channel_sales", quota_key: "BDR", ticket_type: "Lote 0", target_value: 10 }, { metric_key: "channel_sales", quota_key: "BDR", ticket_type: "Lote 1", target_value: 5 }];
    expect(metaDoCanal(goals, "BDR", "Lote 0", batchOf)).toBe(10);
    expect(metaDoCanal(goals, "BDR", null, batchOf)).toBe(15);
    expect(metaDoCanal(goals, "Anúncios", "Lote 0", batchOf)).toBeNull();
  });
  it("inclui Associações e Redes sem vendas com a meta cadastrada de 50 no Lote 2", () => {
    const goals = [{ metric_key: "channel_sales", quota_key: "Associações e Redes", ticket_type: "Lote 2", target_value: 50 }];
    const canal = vendasPorCanal([], goals).find((c) => c.label === "Associações e Redes");
    expect(canal).toEqual({ label: "Associações e Redes", value: 0, amount: 0 });
    expect(metaDoCanal(goals, "Associações e Redes", "Lote 2", batchOf)).toBe(50);
    expect(metaDoCanal(goals, "Associações e Redes", "Lote 1", batchOf)).toBeNull();
    expect(metaDoCanal(goals, "Associações e Redes", null, batchOf)).toBe(50);
  });
  it("canais cadastrados não duplicam aliases nem alteram as vendas atribuídas", () => {
    const goals = [{ metric_key: "channel_sales", quota_key: "instagram" }, { metric_key: "channel_sales", quota_key: "Associações e Redes" }];
    const canais = vendasPorCanal([v({ utm_source: "instagram" }), v()], goals);
    expect(canais.filter((c) => c.label === "Redes sociais")).toHaveLength(1);
    expect(canais.find((c) => c.label === "Redes sociais")?.value).toBe(1);
    expect(canais.find((c) => c.label === "Associações e Redes")?.value).toBe(0);
    expect(canais.reduce((s, c) => s + c.value, 0)).toBe(2);
  });
  it("inclui todos os canais personalizados sem vendas e une diferenças de maiúsculas", () => {
    const goals = [
      { metric_key: "channel_sales", quota_key: "Influenciadores", ticket_type: "Lote 1", target_value: 5 },
      { metric_key: "channel_sales", quota_key: " influenciadores ", ticket_type: "Lote 2", target_value: 10 },
      { metric_key: "channel_sales", quota_key: "Associações e Redes", ticket_type: "Lote 2", target_value: 50 },
      { metric_key: "revenue", quota_key: "Não é canal", target_value: 100 },
    ];
    const canais = vendasPorCanal([], goals);
    expect(canais.filter((c) => c.label.toLowerCase() === "influenciadores")).toEqual([{ label: "Influenciadores", value: 0, amount: 0 }]);
    expect(metaDoCanal(goals, "Influenciadores", "Lote 1", batchOf)).toBe(5);
    expect(metaDoCanal(goals, "Influenciadores", "Lote 2", batchOf)).toBe(10);
    expect(metaDoCanal(goals, "Influenciadores", null, batchOf)).toBe(15);
    expect(canais.some((c) => c.label === "Não é canal")).toBe(false);
  });
  it("aliases de metas usam o canal correto no lote e no evento sem duplicar vendas", () => {
    const goals = [
      { metric_key: "channel_sales", quota_key: "Meta Ads", ticket_type: "Lote 1", target_value: 20 },
      { metric_key: "channel_sales", quota_key: "Anúncios", ticket_type: "Lote 2", target_value: 25 },
    ];
    const canais = vendasPorCanal([v({ utm_source: "google", utm_medium: "cpc" })], goals);
    expect(canais.filter((c) => c.label === "Anúncios")).toEqual([{ label: "Anúncios", value: 1, amount: 100 }]);
    expect(canais.some((c) => c.label === "Meta Ads")).toBe(false);
    expect(metaDoCanal(goals, "Anúncios", "Lote 1", batchOf)).toBe(20);
    expect(metaDoCanal(goals, "Anúncios", null, batchOf)).toBe(45);
  });
});

describe("vendasPorCanal sem meta do canal", () => {
  it("nunca perde a venda institucional quando não há meta do canal", () => {
    const t = { source: "pipedrive", deal_id: "38696", quantity: 50, total_price: 100 } as any;
    const rows = vendasPorCanal([t], []);
    expect(rows.reduce((s, r) => s + r.value, 0)).toBe(50);
    expect(rows.find((r) => r.label === "Associações e Redes")?.value).toBe(50);
  });
});
