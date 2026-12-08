import { describe, expect, it } from "vitest";
import { buildTeamRanking, emDestaque } from "@/components/dashboard/TeamRanking";
import { diaBrasilia } from "@/lib/batchCalendar";

describe("ranking da equipe segue o calendário de lotes", () => {
  it("o lote atual é o do calendário, mesmo sem venda nele ainda", () => {
    const hoje = diaBrasilia();
    const ontem = diaBrasilia(new Date(Date.now() - 86400000));
    const venda = { quantity: 2, total_price: 100, coupon_code: "KARINY5", ticket_type: "Lote 0 | Ingresso Padrão", sold_at: `${ontem}T15:00:00Z`, status: "approved" } as never;
    const r = buildTeamRanking([venda], [], [
      { name: "Lote 0", start_date: "2020-01-01", end_date: ontem },
      { name: "Lote 1", start_date: hoje, end_date: "2099-12-31" },
    ]);
    expect(r.loteAtual).toBe("Lote 1");
    expect(r.lotes.map((l) => l.lote)).toEqual(["Lote 1", "Lote 0"]);
    expect(r.campeoes.map((c) => c.lotes)).toEqual([["Lote 0"]]);
  });
});

describe("Hall da fama ordena por lotes vencidos", () => {
  const venda = (cupom: string, lote: string, quantity: number) => ({ quantity, total_price: 100, coupon_code: cupom, ticket_type: `${lote} | Ingresso Padrão`, sold_at: "2026-01-01T15:00:00Z", status: "approved" }) as never;
  const calendario = [
    { name: "Lote 0", start_date: "2020-01-01", end_date: "2020-01-31" },
    { name: "Lote 1", start_date: "2020-02-01", end_date: "2020-02-28" },
    { name: "Lote 2", start_date: "2020-03-01", end_date: "2020-03-31" },
    { name: "Lote 3", start_date: "2020-04-01", end_date: "2020-04-30" },
    { name: "Lote 4", start_date: "2020-05-01", end_date: "2099-12-31" },
  ];

  it("mais lotes primeiro, vitória recente desempata a ordem e o vigente não conta", () => {
    const r = buildTeamRanking([venda("KARINY5", "Lote 0", 50), venda("MICHEL5", "Lote 1", 2), venda("KARINY5", "Lote 1", 1), venda("FABIANA5", "Lote 2", 3), venda("MICHEL5", "Lote 3", 1), venda("KARINY5", "Lote 4", 9)], [], calendario);
    expect(r.campeoes.map((c) => c.lotes)).toEqual([["Lote 3", "Lote 1"], ["Lote 2"], ["Lote 0"]]);
  });

  it("destaca até 4; empate que não cabe vai para o Ver mais, menos na liderança", () => {
    const d = (...vendas: number[]) => emDestaque(vendas.map((v) => ({ vendas: v }))).length;
    expect(d(14, 11, 9, 7, 6)).toBe(4);
    expect(d(60, 3, 3, 2, 2, 2)).toBe(3);
    expect(d(1, 1, 1, 1, 1, 1)).toBe(4);
    expect(d(2, 1)).toBe(2);
    expect(d()).toBe(0);
  });
});
