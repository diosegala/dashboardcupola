import { describe, expect, it } from "vitest";
import { buildBuyers, maskCpf, visibleContact, type EventRef } from "@/lib/buyers";

// Leitura do visualizador: e-mail, telefone e CPF chegam como chaves secretas ("#...").
const ev = (slug: string, end: string): EventRef => ({ slug, name: slug, year: end.slice(0, 4), label: slug, endDate: end });

const linha = (oid: string, nome: string, email: string, cpf: string | null) => ({
  sympla_order_id: oid,
  participant_data: {
    first_name: nome.split(" ")[0],
    last_name: nome.split(" ").slice(1).join(" "),
    email,
    order_id: oid,
    order_status: "A",
    ticket_sale_price: "100",
    custom_form: cpf ? [{ name: "CPF", value: cpf }] : [],
  },
  order_data: null,
});

describe("compradores pela leitura do visualizador", () => {
  it("junta a mesma pessoa entre eventos pela chave do CPF", () => {
    const { people } = buildBuyers([
      { event: ev("a-2026", "2026-05-01"), rows: [linha("1", "Ana Souza", "#e1", "#c9")] as any },
      { event: ev("a-2027", "2027-05-01"), rows: [linha("2", "Ana S", "#e2", "#c9")] as any },
    ]);
    expect(people).toHaveLength(1);
    expect(Object.keys(people[0].events).sort()).toEqual(["a-2026", "a-2027"]);
  });

  it("nunca mostra a chave como contato ou CPF", () => {
    expect(visibleContact("#abc")).toBeNull();
    expect(visibleContact("ana@x.com")).toBe("ana@x.com");
    expect(maskCpf("#abc")).toBe("—");
  });
});
