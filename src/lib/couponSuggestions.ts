import { normalizeCode, parseCoupon, type CouponPerson } from "@/lib/coupons";
import { batchOf, batchOrder } from "@/lib/batches";
import { chave } from "@/lib/invoicedTickets";
import { ticketCategory } from "@/lib/ticketCategory";

// Cupom que parece ser de alguém da equipe, mas ainda não está na ficha de ninguém (FABIANA10 de quem só tem FABIANA5).
// Só passa a contar no ranking depois que um administrador aprova: o código entra na ficha da pessoa (coupon_people).
export interface CouponSuggestion<P> {
  code: string;
  discount: string | null;
  quantity: number;
  revenue: number;
  // Ingressos em cada lote: onde a aprovação soma no ranking.
  batches: { batch: string; quantity: number }[];
  // Da mais provável para a menos provável.
  people: P[];
}

type Sale = { coupon_code?: string | null; status?: string | null; quantity?: number | null; total_price?: number | string | null; unit_price?: number | string | null; ticket_type?: string | null };

const semNumero = (code: string) => normalizeCode(code).replace(/\d+$/, "");
const base = (code: string) => chave(semNumero(code));

// 3: mesmo nome de um cupom da ficha (LETICIA20 x LETICIA10). 2: mesmo nome com letra repetida (SUELEN x SUELLEN).
// 1: primeiro nome da pessoa, com até duas letras do sobrenome depois dele (FABIANAF10, ISABELLESA10). 0: não parece ser dela.
function semelhanca(code: string, p: CouponPerson): number {
  const alvo = base(code);
  if (alvo.length < 3) return 0;
  if (p.codes.some((c) => semNumero(c) === semNumero(code))) return 3;
  if (p.codes.some((c) => base(c) === alvo)) return 2;
  const primeiro = chave(p.name.trim().split(/\s+/)[0]);
  if (primeiro.length < 3) return 0;
  if (alvo === primeiro) return 1;
  return primeiro.length >= 4 && alvo.startsWith(primeiro) && alvo.length - primeiro.length <= 2 ? 1 : 0;
}

// dismissed: códigos que um administrador marcou como "Não é da equipe".
// Só vendas pagas: pendentes, cancelados, estornados e cortesias nunca geram aviso.
export function couponSuggestions<P extends CouponPerson>(sales: Sale[], people: P[], dismissed: string[] = []): CouponSuggestion<P>[] {
  const decididos = new Set([...people.flatMap((p) => p.codes), ...dismissed].map(normalizeCode));
  const porCodigo = new Map<string, CouponSuggestion<P>>();
  sales.forEach((t) => {
    if (ticketCategory(t) !== "pagos") return;
    const c = parseCoupon(t.coupon_code);
    // Cupom de 5% com nome já conta sozinho na equipe; resgate, palestrante e faturado têm regra própria.
    if (!c || c.group !== "parceiro") return;
    const code = normalizeCode(c.code);
    if (decididos.has(code)) return;
    let s = porCodigo.get(code);
    if (!s) {
      const notas = people.map((p) => [p, semelhanca(code, p)] as const).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
      s = { code, discount: c.discount, quantity: 0, revenue: 0, batches: [], people: notas.map(([p]) => p) };
      porCodigo.set(code, s);
    }
    s.quantity += t.quantity || 0;
    s.revenue += Number(t.total_price || 0);
    const batch = batchOf(t.ticket_type);
    if (!batch) return;
    const b = s.batches.find((x) => x.batch === batch);
    if (b) b.quantity += t.quantity || 0;
    else s.batches.push({ batch, quantity: t.quantity || 0 });
    s.batches.sort((x, y) => batchOrder(x.batch) - batchOrder(y.batch));
  });
  return [...porCodigo.values()].filter((s) => s.people.length > 0).sort((a, b) => b.quantity - a.quantity || a.code.localeCompare(b.code));
}
