import { afterEach, describe, expect, it } from "vitest";
import { buildTeamRanking } from "@/components/dashboard/TeamRanking";
import { splitTickets } from "@/hooks/useCommercialMetrics";
import { setCouponPeople, type CouponPerson } from "./coupons";
import { couponSuggestions } from "./couponSuggestions";

const pessoa = (name: string, ...codes: string[]): CouponPerson => ({ name, codes, sellerNames: [], outsideRanking: false });
const venda = (coupon_code: string, status = "APPROVED") => ({ coupon_code, status, quantity: 1, total_price: 900, unit_price: 900, ticket_type: "Lote 2 | Padrão (dias 20 e 21)", sold_at: "2026-12-03T12:00:00Z" });
const equipe = [pessoa("Fabiana", "FABIANA5"), pessoa("Letícia A", "LETICIAA5"), pessoa("Leticia B", "LETICIAC5", "LETICIA10"), pessoa("Suellen", "SUELLEN5"), pessoa("Isabelle", "ISABELLE5")];
const sugestoes = (...v: ReturnType<typeof venda>[]) => couponSuggestions(v, equipe).map((s) => [s.code, s.quantity, s.people.map((p) => p.name)]);

afterEach(() => setCouponPeople([]));

describe("cupons parecidos com os da equipe", () => {
  it("outro desconto do mesmo nome é sugerido para a pessoa, somando as vendas", () =>
    expect(sugestoes(venda("10.00% - FABIANA10"), venda("10.00% - FABIANA10"))).toEqual([["FABIANA10", 2, ["Fabiana"]]]));
  it("nome repetido na equipe: mostra as opções, a ficha com o mesmo cupom primeiro", () =>
    expect(sugestoes(venda("20.00% - LETICIA20"))).toEqual([["LETICIA20", 1, ["Leticia B", "Letícia A"]]]));
  it("separa os ingressos por lote", () =>
    expect(couponSuggestions([venda("10.00% - FABIANA10"), { ...venda("10.00% - FABIANA10"), ticket_type: "Lote 1 | VIP" }, venda("10.00% - FABIANA10")], equipe)[0].batches)
      .toEqual([{ batch: "Lote 1", quantity: 1 }, { batch: "Lote 2", quantity: 2 }]));
  it("aceita grafia diferente e letras do sobrenome", () => {
    expect(sugestoes(venda("10.00% - SUELEN10"))[0][2]).toEqual(["Suellen"]);
    expect(sugestoes(venda("10.00% - ISABELLESA10"))[0][2]).toEqual(["Isabelle"]);
  });
  it("cancelado, estornado, pendente e cortesia nunca geram aviso", () =>
    expect(sugestoes(venda("10.00% - FABIANA10", "CANCELLED"), venda("10.00% - FABIANA10", "refunded"), venda("10.00% - FABIANA10", "PENDING"), venda("100.00% - FABIANA100"))).toEqual([]));
  it("marcado como não é da equipe não volta", () =>
    expect(couponSuggestions([venda("10.00% - FABIANA10"), venda("15.00% - FABIANA15")], equipe, ["FABIANA10"]).map((s) => s.code)).toEqual(["FABIANA15"]));
  it("parceiro, Imobi e cupom já cadastrado não geram aviso", () =>
    expect(sugestoes(venda("40.00% - MAXIMIZA40"), venda("10.00% - IMOBI10"), venda("R$ 182.10 - VALEDOMINHO"), venda("10.00% - LETICIA10"))).toEqual([]));
});

describe("ranking da equipe", () => {
  const vendas = [venda("5.00% - FABIANA5"), venda("10.00% - FABIANA10"), venda("5.00% - FABIANA5", "CANCELLED"), venda("10.00% - FABIANA10", "refunded")];
  const fabiana = () => buildTeamRanking(splitTickets(vendas as any).paying, [], []).lotes[0].ranking.map((v) => [v.nome, v.vendas]);
  it("cupom aprovado soma na mesma pessoa, inclusive vendas antigas; cancelado nunca conta", () => {
    setCouponPeople([pessoa("Fabiana", "FABIANA5")]);
    expect(fabiana()).toEqual([["Fabiana", 1]]);
    setCouponPeople([pessoa("Fabiana", "FABIANA5", "FABIANA10")]);
    expect(fabiana()).toEqual([["Fabiana", 2]]);
  });
});
