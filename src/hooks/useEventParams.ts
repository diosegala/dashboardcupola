import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useEvent } from "@/hooks/useEvent";
import { parametrosDoEvento, type ParametrosEvento } from "@/lib/eventParams";
import { lerSistemasDoEvento } from "@/lib/eventSystems";

// Parâmetros do evento selecionado nos sistemas (produto de ingresso, sigla, nome). Sem configuração salva, vale o
// padrão pelo nome do evento (Summit). null = evento sem parâmetros: as telas avisam em vez de mostrar outros produtos.
export function useEventParams(): { params: ParametrosEvento | null; isLoading: boolean } {
  const { event } = useEvent();
  const sis = useQuery({
    queryKey: ["event_systems_params", event.id],
    enabled: !!event.id,
    staleTime: 5 * 60 * 1000,
    queryFn: () => lerSistemasDoEvento(event.id as string),
  });
  const params = useMemo(() => parametrosDoEvento(event.name, sis.data?.evento), [event.name, sis.data?.evento]);
  return { params, isLoading: !!event.id && sis.isLoading };
}
