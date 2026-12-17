import type { Ticket } from "@/hooks/useCommercialMetrics";
import { cupomImobi, normalizeCode, parseCoupon, personBySeller } from "@/lib/coupons";
import { chave } from "@/lib/invoicedTickets";
import { canalDoCupomInstitucional, canalDoNegocio, cuponsDoCanal, negociosDoCanal } from "@/lib/channelDeals";

// Canais do planejamento, na ordem do card. "Sem canal identificado" fica fora das metas.
export const CANAIS = [
  "BDR",
  "Anúncios",
  "Equipe CUPOLA",
  "Imobi Report",
  "E-mail marketing",
  "Patrocinadores",
  "Instagram Rodrigo",
  "Redes sociais",
  "Associações e Redes",
  "Influenciadores",
  "Atendimento Educação",
] as const;
export const SEM_CANAL = "Sem canal identificado";

// Nomes antigos digitados nas metas que caem num canal novo.
const APELIDOS: Record<string, string> = {
  "meta ads": "Anúncios", "google ads": "Anúncios", anuncios: "Anúncios", "anúncios": "Anúncios", midia: "Anúncios",
  instagram: "Redes sociais", whatsapp: "Redes sociais", linkedin: "Redes sociais", "redes sociais": "Redes sociais",
  email: "E-mail marketing", "e-mail": "E-mail marketing", "rd station": "E-mail marketing",
  patrocinador: "Patrocinadores", equipe: "Equipe CUPOLA",
  "redes e associações": "Associações e Redes", "associações": "Associações e Redes", "associacoes e redes": "Associações e Redes", "redes e associacoes": "Associações e Redes",
};
export function canalDaMeta(nome: string | null | undefined): string | null {
  const t = (nome ?? "").trim().toLowerCase();
  if (!t) return null;
  const fixo = CANAIS.find((c) => c.toLowerCase() === t);
  return fixo ?? APELIDOS[t] ?? (nome ?? "").trim();
}

// UTM às vezes vem como códigos de letra ("{98,100,114}"): volta para texto minúsculo.
function texto(v: string | null | undefined): string {
  const t = (v ?? "").trim();
  const codes = t.match(/^[({[]?\s*(\d{2,3}(?:\s*,\s*\d{2,3})+)\s*[)}\]]?$/);
  return (codes ? String.fromCharCode(...codes[1].split(",").map((n) => Number(n.trim()))) : t).trim().toLowerCase();
}

// Cupom da Letícia Bello em qualquer variação (LETICIAC5, LETICIA10, LEITICIA10…), menos LETICIAA5 (outra Letícia).
export function cupomBello(code: string | null | undefined): boolean {
  const c = normalizeCode((code ?? "").replace(/^.*\s-\s/, ""));
  return /^LEI?TICIA/.test(c) && !/^LETICIAA/.test(c);
}

// O nome do patrocinador costuma virar cupom (Maximiza Imóveis → MAXIMIZA40). Só olha cupons fora dos grupos conhecidos
// (equipe, resgate, palestrante) e exige ao menos 4 letras, para não confundir nomes curtos.
export function cupomDePatrocinador(raw: string | null | undefined, empresas: (string | null | undefined)[]): boolean {
  const c = parseCoupon(raw);
  if (c?.group !== "parceiro") return false;
  const codigo = chave(c.code.replace(/\d+$/, ""));
  if (codigo.length < 4) return false;
  return empresas.some((e) => {
    const k = chave(e);
    return k.length >= 4 && (k.startsWith(codigo) || codigo.startsWith(k));
  });
}

function vendedorBello(seller: unknown): boolean {
  const s = String(seller ?? "").toLowerCase();
  if (/bello/.test(s) || /^leticia\s*(c|10|15)?$/.test(s.trim())) return true;
  return !!personBySeller(seller)?.codes.some(cupomBello);
}

// Parceria do Atendimento Educação: link marcado com "isabelle" no medium, ou o cupom VALEDOMINHO sem link.
// Não conta para ninguém da equipe, a não ser que o cupom seja de uma pessoa ou de patrocinador (08/12/2026).
const linkDeParceria = (medium: string) => medium === "isabelle";

// Canal pelo link parametrizado; null quando o link não identifica canal.
function canalDoLink(source: string, medium: string): string | null {
  const ambos = `${source} ${medium}`;
  if (!source && !medium) return null;
  if (/bdr/.test(ambos) || cupomBello(source)) return "BDR";
  if (medium === "timecupola") return "Equipe CUPOLA";
  // "imobi" no começo da palavra: conexaoimobi e imobiliaria são outras empresas. 100mais é campanha da Imobi.
  if (/(^|[^a-z])imobi(?!l)/.test(ambos) || /(^|[^a-z0-9])(100|cem)[-_\s]?mais/.test(ambos)) return "Imobi Report";
  if (/patrocin/.test(ambos)) return "Patrocinadores";
  // O source é o nome do parceiro: não pode ser lido como anúncio ou rede social. Decide o cupom e, sem dono, a parceria.
  if (linkDeParceria(medium)) return null;
  if (/(^|\s)(rd[-\s]?station|rd|e-?mail)/.test(ambos)) return "E-mail marketing";
  if (/rodrigo/.test(medium) && /(instagram|^ig$)/.test(source)) return "Instagram Rodrigo";
  if (/(meta|facebook|fb|google|ads|cpc|paid)/.test(ambos)) return "Anúncios";
  if (/(instagram|^ig$|whats|linkedin)/.test(source)) return "Redes sociais";
  return null;
}

// Regras de atribuição: faturado → link → cupom → sem canal.
export function canalDe(t: Ticket): string {
  const institucional = canalDoNegocio(t);
  if (institucional) return institucional;
  const cupomInstitucional = canalDoCupomInstitucional(t);
  if (cupomInstitucional) return cupomInstitucional;
  if (t.source === "pipedrive") return vendedorBello(t.seller ?? t.seller_name) ? "BDR" : "Equipe CUPOLA";
  const doLink = canalDoLink(texto(t.utm_source), texto(t.utm_medium));
  if (doLink) return doLink;
  if (t.coupon_code) {
    if (cupomBello(t.coupon_code)) return "BDR";
    if (cupomImobi(t.coupon_code)) return "Imobi Report";
    if (t.sponsor_coupon) return "Patrocinadores";
    if (parseCoupon(t.coupon_code)?.group === "equipe") return "Equipe CUPOLA";
    if (parseCoupon(t.coupon_code)?.code === "VALEDOMINHO") return "Atendimento Educação";
  }
  if (linkDeParceria(texto(t.utm_medium))) return "Atendimento Educação";
  return SEM_CANAL;
}

// O que compõe cada canal que junta mais de uma fonte: texto do "i" no card Vendas por canal.
// SEMPRE que uma regra acima (canalDoLink, canalDe, cupomImobi, canalDoNegocio) ganhar uma fonte nova, atualize aqui.
// Negócios e cupons institucionais entram sozinhos, pelas listas NEGOCIOS_INSTITUCIONAIS e CUPONS_INSTITUCIONAIS.
const FONTES_DO_CANAL: Record<string, string[]> = {
  BDR: [
    "Faturados no Pipedrive com a Letícia Bello como vendedora",
    "Links com \"bdr\" na UTM",
    "Cupons da Letícia Bello (LETICIAC5, LETICIA10…), menos LETICIAA5",
  ],
  "Anúncios": ["Links de Meta/Facebook e Google Ads (UTM com meta, facebook, fb, google, ads, cpc ou paid)"],
  "Equipe CUPOLA": [
    "Faturados no Pipedrive das demais pessoas da equipe",
    "Links com medium \"timecupola\"",
    "Cupons nominais da equipe (nome + 5, ex.: EMILLYN5)",
  ],
  "Imobi Report": [
    "Cupons da Imobi (IMOBI5, IMOBI10, IMOBIREPORT…)",
    "Cupons da campanha 100MAIS (100MAIS, 100MAIS15…)",
    "Links com \"imobi\" ou \"100mais\" na UTM",
    "Faturados no Pipedrive com Imobi ou 100 Mais como vendedor",
  ],
  "E-mail marketing": ["Links do RD Station ou de e-mail (UTM com rd, rdstation ou email)"],
  Patrocinadores: [
    "Links com \"patrocin\" na UTM",
    "Cupons com o nome de uma empresa que fechou patrocínio (ex.: MAXIMIZA40)",
  ],
  "Redes sociais": ["Links de Instagram, WhatsApp e LinkedIn (fora o Instagram do Rodrigo)"],
  "Atendimento Educação": [
    "Links de parceria com medium \"isabelle\" (sem cupom da equipe nem de patrocinador)",
    "Cupom VALEDOMINHO",
  ],
};

// Texto do "i" do canal, uma fonte por linha; null quando o canal não tem fontes listadas (fica sem "i").
// Com as vendas do evento, lista os cupons institucionais que de fato apareceram.
export function fontesDoCanal(canal: string, vendas: Ticket[] = []): string | null {
  const fontes = [...(FONTES_DO_CANAL[canal] ?? []), ...negociosDoCanal(canal).map((n) => `Faturado institucional: ${n}`), ...cuponsDoCanal(canal, vendas)];
  return fontes.length ? fontes.map((f) => `• ${f}`).join("\n") : null;
}

// Ingressos e valor por canal: canais fixos, canais cadastrados nas metas e sem canal ao final.
export function vendasPorCanal(pagantes: Ticket[], goals: { metric_key: string; quota_key?: string | null }[] = []) {
  const map = new Map<string, { value: number; amount: number }>();
  CANAIS.forEach((c) => map.set(c, { value: 0, amount: 0 }));
  goals.filter((g) => g.metric_key === "channel_sales").forEach((g) => {
    const canal = canalDaMeta(g.quota_key);
    if (canal && ![...map.keys()].some((nome) => nome.toLowerCase() === canal.toLowerCase())) {
      map.set(canal, { value: 0, amount: 0 });
    }
  });
  map.set(SEM_CANAL, { value: 0, amount: 0 });
  pagantes.forEach((t) => {
    const canal = canalDe(t);
    const nome = [...map.keys()].find((k) => k.toLowerCase() === canal.toLowerCase()) ?? canal;
    if (!map.has(nome)) map.set(nome, { value: 0, amount: 0 });
    const c = map.get(nome)!;
    c.value += t.quantity || 0;
    c.amount += Number(t.total_price || 0);
  });
  return Array.from(map.entries()).map(([label, v]) => ({ label, ...v }));
}

// Meta do canal no lote (ou soma dos lotes em Evento todo); null quando não há meta.
export function metaDoCanal(goals: any[], canal: string, lote: string | null, batchOf: (s: string | null | undefined) => string | null): number | null {
  const doCanal = goals.filter((g) => g.metric_key === "channel_sales" && canalDaMeta(g.quota_key)?.toLowerCase() === canal.trim().toLowerCase() && (lote === null || batchOf(g.ticket_type) === lote));
  return doCanal.length ? doCanal.reduce((s, g) => s + Number(g.target_value || 0), 0) : null;
}
