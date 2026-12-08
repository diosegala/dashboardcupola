import { describe, expect, it } from "vitest";
import { buildTeamRanking, posicaoDe } from "@/components/dashboard/TeamRanking";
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
});

describe("desempate do ranking", () => {
  const calendario = [{ name: "Lote 1", start_date: "2020-01-01", end_date: "2020-01-31" }, { name: "Lote 2", start_date: "2020-02-01", end_date: "2099-12-31" }];
  const venda = (cupom: string, quantity: number, total_price: number, sold_at: string) => ({ quantity, total_price, coupon_code: cupom, ticket_type: "Lote 1 | Ingresso Padrão", sold_at, status: "approved" }) as never;
  const placar = (...vendas: never[]) => {
    const r = buildTeamRanking(vendas, [], calendario);
    const ranking = r.lotes.find((l) => l.lote === "Lote 1")!.ranking;
    return { linhas: ranking.map((v) => `${posicaoDe(ranking, v)} ${v.nome}`), campeoes: r.campeoes.map((c) => c.nome) };
  };

  it("mais ingressos vence, mesmo com valor menor", () => {
    expect(placar(venda("DARIO5", 1, 3950, "2020-01-02T10:00:00Z"), venda("CATIANE5", 2, 2188, "2020-01-03T10:00:00Z")).linhas).toEqual(["1 Catiane", "2 Dario"]);
  });

  it("mesma quantidade: maior valor fica na frente e vence o lote sozinho", () => {
    const p = placar(venda("SUELLEN5", 1, 799, "2020-01-01T10:00:00Z"), venda("FABIANA5", 1, 1972.48, "2020-01-02T10:00:00Z"), venda("DARIO5", 1, 3950.49, "2020-01-03T10:00:00Z"));
    expect(p).toEqual({ linhas: ["1 Dario", "2 Fabiana", "3 Suellen"], campeoes: ["Dario"] });
  });

  it("mesma quantidade e valor: quem chegou primeiro; igual em tudo divide a posição", () => {
    const p = placar(venda("JANILE5", 1, 0.3, "2020-01-02T10:00:00Z"), venda("FABIANA5", 1, 0.1 + 0.2, "2020-01-01T10:00:00+00:00"), venda("ANA5", 1, 0.3, "2020-01-02T10:00:00Z"));
    expect(p.linhas).toEqual(["1 Fabiana", "2 Ana", "2 Janile"]);
  });
});
