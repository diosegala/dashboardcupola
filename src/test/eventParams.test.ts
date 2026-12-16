import { describe, expect, it } from "vitest";
import { edicaoNoNome, ehProdutoDeIngresso, marcaDoEvento, PARAMETROS_SUMMIT, parametrosDoEvento, semTagDoEvento, tituloDoEvento } from "@/lib/eventParams";
import { invoicedToTickets, parseDealTitle } from "@/lib/invoicedTickets";

// As regras antigas, fixas no código, para garantir que o Summit continua igual.
const ANTIGA = /summit|\[\s*sum\s*\d*\s*\]|\bsum\s*\d{2}\b/i;
const NOMES = ["[SUM27] Lote zero", "Summit 2026 - abertura", "sum27-segredo", "[ SUM ] Copa | 3 ingressos", "Reforma tributária", "Resumo semanal", "Consumo 27", "[REF] Buritis"];

describe("parâmetros do evento", () => {
  it("Summit sem configuração usa o padrão; outro evento sem configuração fica sem parâmetros", () => {
    expect(parametrosDoEvento("CUPOLA Summit 2028", null)).toEqual(PARAMETROS_SUMMIT);
    expect(parametrosDoEvento("CUPOLA Imersão Locação", null)).toBeNull();
    expect(parametrosDoEvento("CUPOLA Imersão Locação", { nome: "Imersão", sigla: "IML", produtoIngresso: "Ingressos Imersão" })?.sigla).toBe("IML");
  });

  it("Summit reconhece exatamente o mesmo que a regra antiga", () => {
    const marca = marcaDoEvento(PARAMETROS_SUMMIT)!;
    NOMES.forEach((n) => expect(marca.test(n)).toBe(ANTIGA.test(n)));
    expect(edicaoNoNome("[SUM26] Teaser", PARAMETROS_SUMMIT)).toBe("26");
    expect(edicaoNoNome("Summit 2027 abertura", PARAMETROS_SUMMIT)).toBe("27");
    expect(semTagDoEvento("[SUM27] | Lote zero", PARAMETROS_SUMMIT)).toBe("Lote zero");
    expect(ehProdutoDeIngresso("Ingressos Summit VIP", PARAMETROS_SUMMIT)).toBe(true);
    expect(ehProdutoDeIngresso("Cota Ouro Summit", PARAMETROS_SUMMIT)).toBe(false);
    expect(tituloDoEvento("[SUM] Copa | 2 ingressos", PARAMETROS_SUMMIT)).toEqual({ doEvento: true, comSigla: true });
  });

  it("outro evento usa a própria sigla e o próprio produto", () => {
    const p = { nome: "Imersão", sigla: "IML", produtoIngresso: "Ingressos Imersão" };
    const marca = marcaDoEvento(p)!;
    expect(marca.test("[IML26] Convite")).toBe(true);
    expect(marca.test("[SUM27] Lote zero")).toBe(false);
    expect(parseDealTitle("[IML] Copa | 2 ingressos", p).ehSummit).toBe(true);
    expect(parseDealTitle("[SUM] Copa | 2 ingressos", p).ehSummit).toBe(false);
    const deal = { id: "d1", pipedrive_deal_id: "1", title: "Copa", status: "won", value: 100, won_at: "2026-10-01T10:00:00Z" } as any;
    const linhas = [{ deal_id: "d1", name: "Ingressos Imersão Padrão", quantity: 2, item_price: 50, sum: 100 }] as any;
    expect(invoicedToTickets([deal], linhas, [], p).length).toBeGreaterThan(0);
    expect(invoicedToTickets([deal], linhas, [], PARAMETROS_SUMMIT).length).toBe(0);
  });
});
