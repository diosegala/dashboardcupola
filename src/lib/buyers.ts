// Identificação de pessoas e empresas entre eventos, a partir dos dados completos da Sympla.
// Uma pessoa pode aparecer como compradora (quem pagou o pedido) e como participante (quem resgatou o ingresso),
// com variações de nome, e-mail ou telefone. Juntamos os registros que compartilham qualquer identificador forte.

export type Role = "comprador" | "participante";

export interface DetailRow {
  sympla_order_id: string;
  participant_data: any | null;
  order_data: any | null;
  // Cupom usado no ingresso, como a Sympla grava ("10.00% - CODIGO"). Vem das vendas, não dos dados completos.
  coupon?: string | null;
}

export interface EventRef {
  slug: string;
  name: string;
  year: string;
  // Nome curto para etiquetas ("Summit 2026", "Imersão Vendas"), sem o "CUPOLA" na frente.
  label: string;
  endDate: string;
}

export function eventRef(e: { slug: string; name: string; end_date: string }): EventRef {
  const year = e.name.match(/\b(20\d{2})\b/)?.[1] ?? e.end_date.slice(0, 4);
  const label = e.name.replace(/^\s*CUPOLA\s+/i, "").trim() || e.name;
  return { slug: e.slug, name: e.name, year, label, endDate: e.end_date };
}

interface RawRecord {
  event: EventRef;
  role: Role;
  orderId: string;
  name: string | null;
  email: string | null;
  cpf: string | null;
  cnpj: string | null;
  phone: string | null;
  company: string | null;
  status: string | null;
  coupon: string | null;
  // Ingresso com valor (não cortesia). Só vale para participantes.
  paid: boolean;
}

export interface Person {
  id: string;
  name: string;
  emails: string[];
  phones: string[];
  cpf: string | null;
  companies: string[];
  // Por evento: em quais papéis a pessoa apareceu e quantos ingressos resgatou.
  events: Record<string, { event: EventRef; roles: Set<Role>; tickets: number; orders: Set<string>; statuses: Set<string>; coupons: Set<string> }>;
  recurring: boolean;
  // Venda faturada (Pipedrive): quem vendeu e quantos ingressos ainda não foram resgatados na Sympla.
  invoiced?: { seller: string | null; tickets: number };
}

export interface Company {
  id: string;
  name: string;
  cnpj: string | null;
  people: number;
  // Por evento: ingressos, ingressos pagos e quantas pessoas diferentes da empresa vieram.
  events: Record<string, { event: EventRef; tickets: number; paid: number; people: Set<string> }>;
  recurring: boolean;
}

const strip = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const digits = (s: unknown) => String(s ?? "").replace(/\D/g, "");

// Contatos que começam com "#" são chaves secretas vindas do banco (lista da equipe): já estão normalizados.
const isKey = (v: unknown) => String(v ?? "").startsWith("#");
// Contato que a tela pode mostrar: a chave secreta (visualizador e equipe) nunca aparece.
export const visibleContact = (v: string | null | undefined) => (v && !isKey(v) ? v : null);

export function normEmail(e: unknown): string | null {
  if (isKey(e)) return String(e);
  const v = String(e ?? "").trim().toLowerCase();
  return v.includes("@") ? v : null;
}

// Textos que a Sympla e as planilhas põem no lugar do nome (ex.: comprador "Adicionado manualmente" de quem foi
// incluído à mão). Não são nome de ninguém: não aparecem como nome nem juntam pessoas diferentes.
const NOMES_GENERICOS = /^(adicionado manualmente|comprador nao informado|nao informado|sem nome|participante|teste)$/;
export function ehNomeGenerico(n: unknown): boolean {
  const v = strip(String(n ?? "")).toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
  return NOMES_GENERICOS.test(v);
}

export function normName(n: unknown): string | null {
  const v = strip(String(n ?? "")).toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
  if (NOMES_GENERICOS.test(v)) return null;
  return v.split(" ").length >= 2 ? v : null;
}

export function normPhone(p: unknown): string | null {
  if (isKey(p)) return String(p);
  let d = digits(p);
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  return d.length >= 10 ? d.slice(-11) : null;
}

function normCompany(c: unknown): string | null {
  const v = strip(String(c ?? "")).toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\b(ltda|me|eireli|sa|s a|imoveis|imobiliaria)\b/g, " ").replace(/\s+/g, " ").trim();
  return v.length >= 3 ? v : null;
}

function splitDoc(doc: unknown): { cpf: string | null; cnpj: string | null } {
  // CPF como chave secreta (leitura do visualizador): serve para juntar a mesma pessoa, sem mostrar o número.
  if (isKey(doc)) return { cpf: String(doc), cnpj: null };
  const d = digits(doc);
  if (d.length === 11) return { cpf: d, cnpj: null };
  if (d.length === 14) return { cpf: null, cnpj: d };
  return { cpf: null, cnpj: null };
}

function formValue(p: any, test: RegExp): string | null {
  const f = (p?.custom_form ?? []).find((x: any) => test.test(String(x?.name ?? "")));
  const v = f?.value != null ? String(f.value).trim() : "";
  return v || null;
}

function toRecords(row: DetailRow, event: EventRef): RawRecord[] {
  const out: RawRecord[] = [];
  const o = row.order_data;
  const p = row.participant_data;
  const orderId = String(o?.id ?? p?.order_id ?? row.sympla_order_id);

  if (p) {
    const doc = splitDoc(formValue(p, /cpf|cnpj/i));
    out.push({
      event,
      role: "participante",
      orderId,
      name: [p.first_name, p.last_name].filter(Boolean).join(" ") || null,
      email: p.email ?? null,
      cpf: doc.cpf,
      cnpj: doc.cnpj,
      phone: formValue(p, /whats|telefone|celular/i),
      company: formValue(p, /^empresa$|nome da empresa/i),
      status: p.order_status ?? null,
      coupon: row.coupon ?? p.coupon ?? null,
      paid: Number(p.ticket_sale_price) > 0,
    });
  }
  if (o) {
    const inv = o.invoice_info ?? {};
    const doc = splitDoc(inv.doc_number);
    out.push({
      event,
      role: "comprador",
      orderId,
      name: [[o.buyer_first_name, o.buyer_last_name].filter(Boolean).join(" "), inv.client_name].find((n) => n && !ehNomeGenerico(n)) || null,
      email: o.buyer_email ?? null,
      cpf: doc.cpf,
      cnpj: doc.cnpj,
      phone: null,
      company: doc.cnpj ? inv.client_name ?? null : null,
      status: o.order_status ?? null,
      coupon: null,
      paid: false,
    });
  }
  return out;
}

class UnionFind {
  parent: number[] = [];
  add() {
    this.parent.push(this.parent.length);
    return this.parent.length - 1;
  }
  find(i: number): number {
    while (this.parent[i] !== i) {
      this.parent[i] = this.parent[this.parent[i]];
      i = this.parent[i];
    }
    return i;
  }
  union(a: number, b: number) {
    this.parent[this.find(a)] = this.find(b);
  }
}

// Empresas da pessoa: a da compra mais recente primeiro; grafias da mesma empresa ("Imoveis"/"Imóveis", com ou sem
// "Ltda") viram uma só, escrita como na compra mais recente e sem palavra repetida ("Ltda Ltda").
function empresasDaPessoa(recs: { company: string | null; event: EventRef }[]): string[] {
  const grupos = new Map<string, string[]>();
  [...recs]
    .sort((a, b) => String(b.event.endDate ?? "").localeCompare(String(a.event.endDate ?? "")))
    .forEach((r) => {
      if (!r.company?.trim()) return;
      const nome = titleCase(r.company.replace(/\s+/g, " ").trim().replace(/\b(\p{L}+)(\s+\1\b)+/giu, "$1"));
      if (!nome) return;
      const k = normCompany(nome) ?? strip(nome).toLowerCase();
      grupos.set(k, [...(grupos.get(k) ?? []), nome]);
    });
  return [...grupos.values()].map((nomes) => nomes[0]);
}

function mostCommon(values: (string | null)[]): string | null {
  const count = new Map<string, number>();
  values.forEach((v) => v && count.set(v, (count.get(v) || 0) + 1));
  return Array.from(count.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export function buildBuyers(rowsByEvent: { event: EventRef; rows: DetailRow[] }[]) {
  const records: RawRecord[] = [];
  rowsByEvent.forEach(({ event, rows }) => {
    // Comprador entra uma vez por pedido, mesmo com vários ingressos.
    const seenBuyer = new Set<string>();
    rows.forEach((row) =>
      toRecords(row, event).forEach((r) => {
        if (r.role === "comprador") {
          if (seenBuyer.has(r.orderId)) return;
          seenBuyer.add(r.orderId);
        }
        records.push(r);
      }),
    );
  });

  // Contato compartilhado: e-mail ou telefone usado por 3 ou mais primeiros nomes diferentes (ex.: quem da equipe
  // inscreveu várias pessoas com o próprio e-mail). Não é de ninguém em particular, então não junta pessoas.
  // Conta o primeiro nome para não separar a mesma pessoa escrita de jeitos diferentes ("Ana Souza", "Ana P. Souza").
  const nomesPorContato = new Map<string, Set<string>>();
  records.forEach((r) => {
    const n = normName(r.name)?.split(" ")[0];
    if (!n) return;
    [normEmail(r.email) && `e:${normEmail(r.email)}`, normPhone(r.phone) && `t:${normPhone(r.phone)}`].forEach((k) => {
      if (k) nomesPorContato.set(k, (nomesPorContato.get(k) ?? new Set()).add(n));
    });
  });
  const compartilhado = (k: string | null) => !!k && (nomesPorContato.get(k)?.size ?? 0) >= 3;

  // Comprador com contato compartilhado que não é um dos participantes do pedido (ex.: "Anfitrião - Contato"): é só o
  // contato do pedido, não uma pessoa a mais. Vai junto com o primeiro participante do mesmo pedido e mesmo e-mail,
  // sem dar nome à pessoa.
  const anexar = new Map<number, number>();
  const pedidoDe = (r: RawRecord) => `${r.event.slug}|${r.orderId}`;
  const participantes = new Map<string, { i: number; email: string | null; nome: string | null }[]>();
  records.forEach((r, i) => {
    if (r.role !== "participante") return;
    participantes.set(pedidoDe(r), [...(participantes.get(pedidoDe(r)) ?? []), { i, email: normEmail(r.email), nome: normName(r.name) }]);
  });
  records.forEach((r, i) => {
    const email = normEmail(r.email);
    if (r.role !== "comprador" || !email || !compartilhado(`e:${email}`) || r.cpf) return;
    const doPedido = (participantes.get(pedidoDe(r)) ?? []).filter((p) => p.email === email);
    if (!doPedido.length) return;
    const nome = normName(r.name);
    const partes = nome?.split(" ") ?? [];
    const mesmaPessoa = doPedido.some((p) => {
      const q = p.nome?.split(" ") ?? [];
      return partes.length >= 2 && q.length >= 2 && q[0] === partes[0] && q[q.length - 1] === partes[partes.length - 1];
    });
    if (mesmaPessoa) return;
    anexar.set(i, doPedido[0].i);
    r.name = null;
  });

  // Pessoas: juntam por e-mail, CPF, telefone ou nome completo.
  const uf = new UnionFind();
  const byKey = new Map<string, number>();
  records.forEach((r, i) => {
    uf.add();
    if (anexar.has(i)) return;
    const email = normEmail(r.email) ? `e:${normEmail(r.email)}` : null;
    const fone = normPhone(r.phone) ? `t:${normPhone(r.phone)}` : null;
    // No contato compartilhado, junta só quem tem o mesmo primeiro nome e o mesmo último sobrenome (a própria pessoa
    // que inscreveu os outros, escrita de jeitos diferentes), nunca as outras pessoas inscritas com ele.
    const partes = normName(r.name)?.split(" ") ?? [];
    const assinatura = partes.length >= 2 ? `|${partes[0]}|${partes[partes.length - 1]}` : null;
    const doContato = (k: string | null) => (!k ? null : !compartilhado(k) ? k : assinatura ? k + assinatura : null);
    const keys = [
      doContato(email),
      r.cpf && `c:${r.cpf}`,
      doContato(fone),
      normName(r.name) && `n:${normName(r.name)}`,
    ].filter(Boolean) as string[];
    keys.forEach((k) => {
      const j = byKey.get(k);
      if (j === undefined) byKey.set(k, i);
      else uf.union(i, j);
    });
  });

  anexar.forEach((participante, comprador) => uf.union(comprador, participante));

  const groups = new Map<number, RawRecord[]>();
  records.forEach((r, i) => {
    const root = uf.find(i);
    groups.set(root, [...(groups.get(root) ?? []), r]);
  });

  const people: Person[] = Array.from(groups.entries()).map(([root, recs]) => {
    const events: Person["events"] = {};
    recs.forEach((r) => {
      const e = (events[r.event.slug] ??= { event: r.event, roles: new Set(), tickets: 0, orders: new Set(), statuses: new Set(), coupons: new Set() });
      e.roles.add(r.role);
      e.orders.add(r.orderId);
      if (r.status) e.statuses.add(String(r.status).toUpperCase());
      if (r.coupon) e.coupons.add(r.coupon);
      if (r.role === "participante") e.tickets += 1;
    });
    return {
      id: String(root),
      name: titleCase(mostCommon(recs.map((r) => r.name))) || "Sem nome",
      emails: Array.from(new Set(recs.map((r) => normEmail(r.email)).filter(Boolean) as string[])),
      phones: Array.from(new Set(recs.map((r) => normPhone(r.phone)).filter(Boolean) as string[])),
      cpf: mostCommon(recs.map((r) => r.cpf)),
      companies: empresasDaPessoa(recs),
      events,
      recurring: Object.keys(events).length >= 2,
    };
  });

  // Empresas: juntam por CNPJ ou nome normalizado.
  const cuf = new UnionFind();
  const cKey = new Map<string, number>();
  const cRecs: RawRecord[] = records.filter((r) => r.cnpj || normCompany(r.company));
  cRecs.forEach((r) => {
    const i = cuf.add();
    [r.cnpj && `j:${r.cnpj}`, normCompany(r.company) && `m:${normCompany(r.company)}`]
      .filter(Boolean)
      .forEach((k) => {
        const j = cKey.get(k as string);
        if (j === undefined) cKey.set(k as string, i);
        else cuf.union(i, j);
      });
  });
  const cGroups = new Map<number, RawRecord[]>();
  cRecs.forEach((r, i) => {
    const root = cuf.find(i);
    cGroups.set(root, [...(cGroups.get(root) ?? []), r]);
  });
  const personOf = new Map<RawRecord, string>();
  records.forEach((r, i) => personOf.set(r, String(uf.find(i))));
  const companies: Company[] = Array.from(cGroups.entries()).map(([root, recs]) => {
    const events: Company["events"] = {};
    recs.forEach((r) => {
      const e = (events[r.event.slug] ??= { event: r.event, tickets: 0, paid: 0, people: new Set() });
      e.people.add(personOf.get(r) ?? "");
      if (r.role === "participante") e.tickets += 1;
      if (r.paid) e.paid += 1;
    });
    return {
      id: String(root),
      name: titleCase(mostCommon(recs.map((r) => r.company))) || "Sem nome",
      cnpj: mostCommon(recs.map((r) => r.cnpj)),
      people: new Set(recs.map((r) => personOf.get(r))).size,
      events,
      recurring: Object.keys(events).length >= 2,
    };
  });

  return { people, companies };
}

// Pedidos que não estão aprovados (pendentes, recusados, cancelados), um por pedido.
export function pendingOrders(rows: DetailRow[]) {
  const map = new Map<string, { orderId: string; buyer: string; email: string | null; status: string; date: string | null; tickets: number }>();
  rows.forEach((row) => {
    const o = row.order_data;
    const p = row.participant_data;
    const status = String(o?.order_status ?? p?.order_status ?? "").toUpperCase();
    if (!status || status === "APPROVED" || status === "A") return;
    const orderId = String(o?.id ?? p?.order_id ?? row.sympla_order_id);
    const atual = map.get(orderId) ?? {
      orderId,
      buyer: [[o?.buyer_first_name, o?.buyer_last_name].filter(Boolean).join(" "), [p?.first_name, p?.last_name].filter(Boolean).join(" ")].find((n) => n && !ehNomeGenerico(n)) || "Sem nome",
      email: o?.buyer_email ?? p?.email ?? null,
      status,
      date: o?.order_date ?? p?.order_date ?? null,
      tickets: 0,
    };
    if (p) atual.tickets += 1;
    map.set(orderId, atual);
  });
  return Array.from(map.values()).sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? "")));
}

export function maskCpf(cpf: string | null) {
  return cpf && !isKey(cpf) ? `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**` : "—";
}

export function formatPhone(p: string) {
  return p.length === 11 ? `(${p.slice(0, 2)}) ${p.slice(2, 7)}-${p.slice(7)}` : `(${p.slice(0, 2)}) ${p.slice(2, 6)}-${p.slice(6)}`;
}

// Nome com a primeira letra de cada palavra em maiúscula ("QUATRO VENTOS ADM" → "Quatro Ventos Adm").
const MINUSCULAS = new Set(["de", "da", "do", "dos", "das", "e"]);
export function titleCase(s: unknown): string {
  return String(s ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("pt-BR")
    .split(" ")
    .map((w, i) => (i > 0 && MINUSCULAS.has(w) ? w : w.replace(/^\p{L}/u, (c) => c.toLocaleUpperCase("pt-BR"))))
    .join(" ");
}

// Semelhança entre dois nomes (0 a 1), ignorando acentos, maiúsculas e espaços.
export function nameSimilarity(a: unknown, b: unknown): number {
  const x = normName(a) ?? "";
  const y = normName(b) ?? "";
  if (!x || !y) return 0;
  if (x === y) return 1;
  const d: number[] = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= y.length; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (x[i - 1] === y[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return 1 - d[y.length] / Math.max(x.length, y.length);
}

// Quem veio no evento anterior já comprou o próximo? Casa só pelo nome da pessoa (90% iguais ou mais);
// empresa não conta, porque várias pessoas da mesma empresa compram. Devolve o cupom da compra encontrada.
export function matchNextEvent(name: string, compras: { name: string; coupon: string | null }[]) {
  let melhor: { name: string; coupon: string | null } | null = null;
  let nota = 0;
  for (const c of compras) {
    const s = nameSimilarity(name, c.name);
    if (s >= 0.9 && s > nota) {
      melhor = c;
      nota = s;
    }
  }
  return melhor ? { comprou: true, coupon: melhor.coupon } : { comprou: false, coupon: null };
}

// Comprou o evento: tem pedido aprovado nele (pendente, cancelado ou recusado não conta).
const APROVADOS = new Set(["APPROVED", "A"]);
export function comprouEvento(p: Person, slug: string): boolean {
  const e = p.events[slug];
  return !!e && (e.statuses.size === 0 || Array.from(e.statuses).some((s) => APROVADOS.has(s)));
}

// Edição anterior do evento (ex.: Summit 2026 para o Summit 2027): o último evento antes dele com o mesmo nome-base
// no endereço; sem nenhum assim, o último evento anterior.
export function edicaoAnterior(eventos: EventRef[], slug: string): EventRef | null {
  const atual = eventos.find((e) => e.slug === slug);
  if (!atual) return null;
  const base = (s: string) => s.replace(/-?\d{4}$/, "");
  const antes = eventos.filter((e) => e.endDate < atual.endDate).sort((a, b) => b.endDate.localeCompare(a.endDate));
  return antes.find((e) => base(e.slug) === base(slug)) ?? antes[0] ?? null;
}

// Empresa (nome) que esteve no evento: para marcar as vendas faturadas, que entram como uma linha por empresa.
export function empresasDoEvento(companies: Company[], slug: string): Set<string> {
  return new Set(companies.filter((c) => c.events[slug]).map((c) => normCompany(c.name)).filter(Boolean) as string[]);
}
export const chaveEmpresa = (nome: unknown) => normCompany(nome);
