import { supabase } from "@/integrations/supabase/client";
import type { ParametrosEvento } from "@/lib/eventParams";

// Como o evento aparece nas contas (parâmetros, conta e funis de ingresso do Pipedrive), lido igual para todos os
// papéis. Usa a função get_event_params do banco (docs/pedido-lovable-fase-2-banco.md); enquanto ela não existir,
// lê a configuração direto, que a equipe de vendas não alcança (aí valem o padrão pelo nome e todas as contas).
export interface SistemasDoEvento {
  configurado: boolean;
  account: string | null;
  funisIngressos: number[];
  evento: Partial<ParametrosEvento> | null;
}

export async function lerSistemasDoEvento(eventId: string): Promise<SistemasDoEvento> {
  const rpc = await supabase.rpc("get_event_params" as any, { p_event_id: eventId });
  if (!rpc.error) {
    const d = rpc.data as { evento?: Partial<ParametrosEvento> | null; crm_account?: string | null; funis_ingressos?: number[] } | null;
    return {
      configurado: !!d,
      account: d?.crm_account?.trim() || null,
      funisIngressos: (d?.funis_ingressos ?? []).map(Number),
      evento: d?.evento ?? null,
    };
  }
  const { data: cfg } = await supabase.from("sponsorship_config").select("crm_account, pipelines, field_mapping").eq("event_id", eventId).maybeSingle();
  return {
    configurado: !!cfg,
    account: cfg?.crm_account?.trim() || null,
    funisIngressos: ((cfg?.pipelines as any[]) ?? []).filter((p) => p.represents === "ingressos").map((p) => Number(p.pipeline_pd_id)),
    evento: (cfg?.field_mapping as any)?._config?.evento ?? null,
  };
}
