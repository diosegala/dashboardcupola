// Regras comuns a todos os eventos. Datas, evento anterior e metas vêm do cadastro de cada evento.
// Data usada só se a tela não receber a do evento (não acontece no painel; fica para os testes).
export const EVENT_DATE = new Date(2027, 4, 19);

// Meta de pagantes de cada evento: métrica "paying_tickets" da tela Metas.
export const PAYING_GOAL_KEY = "paying_tickets";

// Ritmo atual = média dos últimos N dias úteis.
export const CURRENT_PACE_DAYS = 10;

// Cupons que marcam ingressos faturados internamente (sem hífen).
export const INVOICED_COUPON_PREFIX = "FATURADO";

// Status da Sympla que contam como venda concluída.
export function isApproved(status: string | null | undefined): boolean {
  return (status ?? "").toLowerCase() === "approved";
}

// Ingressos que deixaram de existir na Sympla (cancelados, estornados): não aparecem em nenhuma contagem.
export function isCancelled(status: string | null | undefined): boolean {
  return ["cancelled", "canceled", "c", "refunded", "r"].includes((status ?? "").toLowerCase());
}
