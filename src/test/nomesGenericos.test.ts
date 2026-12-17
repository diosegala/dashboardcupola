import { describe, expect, it } from "vitest";
import { buildBuyers, normName } from "@/lib/buyers";

const ev = { slug: "summit-2026", name: "Summit 2026", end_date: "2026-05-22" } as any;
const linha = (id: string, email: string, nome: string) => ({
  sympla_order_id: id,
  order_data: { id, buyer_first_name: "Adicionado", buyer_last_name: "manualmente", buyer_email: email, order_status: "APPROVED" },
  participant_data: { order_id: id, first_name: nome.split(" ")[0], last_name: nome.split(" ")[1], email, order_status: "APPROVED" },
});

describe("nomes genéricos", () => {
  it("não viram chave de nome", () => {
    expect(normName("Adicionado manualmente")).toBeNull();
    expect(normName("Ana Souza")).toBe("ana souza");
  });
  it("pessoas incluídas à mão continuam separadas", () => {
    const { people } = buildBuyers([{ event: ev, rows: [linha("1", "a@x.com", "Ana Souza"), linha("2", "b@x.com", "Bruno Lima")] as any }]);
    expect(people.map((p) => p.name).sort()).toEqual(["Ana Souza", "Bruno Lima"]);
  });
});
