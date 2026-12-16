import { useMemo } from "react";
import { useEvent } from "@/hooks/useEvent";
import { useSponsorshipConfig } from "@/hooks/useSponsorship";
import { parametrosDoEvento, type ParametrosEvento } from "@/lib/eventParams";

// Parâmetros do evento selecionado nos sistemas (produto de ingresso, sigla, nome). Sem configuração salva, vale o
// padrão pelo nome do evento (Summit). null = evento sem parâmetros: as telas avisam em vez de mostrar outros produtos.
export function useEventParams(): { params: ParametrosEvento | null; isLoading: boolean } {
  const { event } = useEvent();
  const config = useSponsorshipConfig(event.id);
  const params = useMemo(() => parametrosDoEvento(event.name, config.data?.evento), [event.name, config.data?.evento]);
  return { params, isLoading: !!event.id && config.isLoading };
}
