import { describe, expect, it } from "vitest";
import { buildBuyers, type EventRef } from "@/lib/buyers";

// Vale para qualquer evento: e-mail ou telefone usado por várias pessoas diferentes não junta essas pessoas.
const ev = (slug: string, end: string): EventRef => ({ slug, name: slug, year: end.slice(0, 4), label: slug, endDate: end });

const linha = (oid: string, nome: string, email: string, comprador?: string, empresa?: string) => ({
  sympla_order_id: oid,
  participant_data: {
    first_name: nome.split(" ")[0],
    last_name: nome.split(" ").slice(1).join(" "),
    email,
    order_id: oid,
    order_status: "APPROVED",
    ticket_sale_price: "100",
    custom_form: empresa ? [{ name: "Empresa", value: empresa }] : [],
  },
  order_data: comprador
    ? { id: oid, buyer_first_name: comprador.split(" ")[0], buyer_last_name: comprador.split(" ").slice(1).join(" "), buyer_email: email, order_status: "APPROVED" }
    : null,
});

describe("contato compartilhado", () => {
  it("separa as pessoas inscritas com o mesmo e-mail e não cria pessoa para o contato do pedido", () => {
    const { people } = buildBuyers([
      {
        event: ev("x-2027", "2027-05-01"),
        rows: [
          linha("1", "Giuliano Lanser", "#e1", "Anfitrião Bc Contato"),
          linha("1", "Tidra Sorribas", "#e1", "Anfitrião Bc Contato"),
        ] as any,
      },
    ]);
    expect(people.map((p) => p.name).sort()).toEqual(["Giuliano Lanser", "Tidra Sorribas"]);
  });

  it("continua juntando a mesma pessoa escrita de jeitos diferentes no contato compartilhado", () => {
    const { people } = buildBuyers([
      { event: ev("x-2026", "2026-05-01"), rows: [linha("1", "Ana Souza", "#e1"), linha("2", "Bruno Lima", "#e1"), linha("3", "Carla Dias", "#e1")] as any },
      { event: ev("x-2027", "2027-05-01"), rows: [linha("4", "Ana Paula Souza", "#e1")] as any },
    ]);
    const ana = people.filter((p) => p.name.startsWith("Ana"));
    expect(ana).toHaveLength(1);
    expect(Object.keys(ana[0].events).sort()).toEqual(["x-2026", "x-2027"]);
    expect(people).toHaveLength(3);
  });

  it("mostra uma grafia por empresa, a da compra mais recente, sem palavra repetida", () => {
    const { people } = buildBuyers([
      { event: ev("x-2026", "2026-05-01"), rows: [linha("1", "Ana Souza", "#e1", undefined, "Quatro Ventos Imóveis Ltda Ltda")] as any },
      { event: ev("x-2027", "2027-05-01"), rows: [linha("2", "Ana Souza", "#e1", undefined, "Quatro Ventos Imoveis")] as any },
    ]);
    expect(people).toHaveLength(1);
    expect(people[0].companies).toEqual(["Quatro Ventos Imoveis"]);
  });
});
