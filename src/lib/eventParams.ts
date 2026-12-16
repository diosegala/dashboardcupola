// Como cada evento aparece nos sistemas ligados ao painel. A conta de cada sistema (Sympla, Pipedrive, RD Station,
// Meta, Google) é uma só para o app; o que muda de um evento para outro são estes parâmetros, configurados no evento.
// O ID do evento na Sympla e os funis do Pipedrive já ficam no próprio evento; aqui ficam os nomes que identificam o
// evento dentro das contas: produto de ingresso no Pipedrive, sigla e nome usados em cards, e-mails e campanhas.

export interface ParametrosEvento {
  // Nome usado nas campanhas, e-mails e cards (ex.: "Summit").
  nome: string;
  // Sigla entre colchetes nos nomes (ex.: "SUM", em "[SUM27] Lote zero" ou "[SUM] Empresa | 3 ingressos").
  sigla: string;
  // Começo do nome do produto de ingresso no Pipedrive (ex.: "Ingressos Summit").
  produtoIngresso: string;
}

// Padrão dos eventos Summit: exatamente as regras que o painel sempre usou.
export const PARAMETROS_SUMMIT: ParametrosEvento = { nome: "Summit", sigla: "SUM", produtoIngresso: "Ingressos Summit" };

const vazio = (p: Partial<ParametrosEvento> | null | undefined) => !p || ![p.nome, p.sigla, p.produtoIngresso].some((v) => String(v ?? "").trim());

// Parâmetros do evento: os configurados; sem configuração, o padrão Summit quando o nome do evento é Summit.
// Outro evento sem configuração fica sem parâmetros (o painel avisa em vez de mostrar dados de outros produtos).
export function parametrosDoEvento(nomeDoEvento: string, salvos?: Partial<ParametrosEvento> | null): ParametrosEvento | null {
  if (!vazio(salvos)) {
    const base = /summit/i.test(nomeDoEvento) ? PARAMETROS_SUMMIT : { nome: "", sigla: "", produtoIngresso: "" };
    const v = (k: keyof ParametrosEvento) => String(salvos?.[k] ?? "").trim() || base[k];
    return { nome: v("nome"), sigla: v("sigla"), produtoIngresso: v("produtoIngresso") };
  }
  return /summit/i.test(nomeDoEvento) ? PARAMETROS_SUMMIT : null;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*");
const sem = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// Nome de campanha ou e-mail do evento: o nome ("summit"), a sigla entre colchetes ("[sum]", "[sum27]") ou a sigla
// com o ano ("sum27"), sem diferença de maiúsculas. Para o Summit é a mesma regra de sempre.
export function marcaDoEvento(p: ParametrosEvento | null): RegExp | null {
  if (!p) return null;
  const partes = [
    p.nome && esc(p.nome),
    p.sigla && `\\[\\s*${esc(p.sigla)}\\s*\\d*\\s*\\]`,
    p.sigla && `\\b${esc(p.sigla)}\\s*\\d{2}\\b`,
  ].filter(Boolean);
  return partes.length ? new RegExp(partes.join("|"), "i") : null;
}

// Ano de edição escrito no nome ([SUM26], "SUM 26", "Summit 2026", "Summit 26"); null quando o nome não diz.
export function edicaoNoNome(nome: string, p: ParametrosEvento | null): string | null {
  if (!p) return null;
  const alt = [p.nome && esc(p.nome), p.sigla && esc(p.sigla)].filter(Boolean).join("|");
  if (!alt) return null;
  const m = nome.match(new RegExp(`\\[?\\s*(?:${alt})\\s*(?:20)?(\\d{2})\\b`, "i"));
  return m ? m[1] : null;
}

// Tira a tag do começo do nome ("[SUM27] Lote zero" vira "Lote zero").
export function semTagDoEvento(nome: string, p: ParametrosEvento | null): string {
  if (!p?.sigla) return nome;
  return nome.replace(new RegExp(`^\\[\\s*${esc(p.sigla)}\\s*\\d*\\s*\\]\\s*[|:-]?\\s*`, "i"), "");
}

// Produto de ingresso do evento no Pipedrive. Cotas, adicionais e outros produtos ficam de fora.
export function ehProdutoDeIngresso(nomeProduto: unknown, p: ParametrosEvento | null): boolean {
  const prefixo = sem(p?.produtoIngresso);
  return !!prefixo && sem(nomeProduto).startsWith(prefixo);
}

// Card do evento pelo título: sigla entre colchetes ("[SUM]") ou o nome ("Summit").
export function tituloDoEvento(titulo: unknown, p: ParametrosEvento | null): { doEvento: boolean; comSigla: boolean } {
  const t = String(titulo ?? "");
  const comSigla = !!p?.sigla && new RegExp(`\\[\\s*${esc(p.sigla)}`, "i").test(t);
  const comNome = !!p?.nome && new RegExp(esc(p.nome), "i").test(t);
  return { doEvento: comSigla || comNome, comSigla };
}
