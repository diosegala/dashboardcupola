import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllPages } from "@/lib/fetchPages";

export function useTicketTypes() {
  return useQuery({
    queryKey: ["ticket_types_distinct"],
    queryFn: async () => {
      const data = await fetchAllPages((from, to) =>
        supabase.from("ticket_sales").select("ticket_type").not("ticket_type", "is", null).order("id").range(from, to) as any,
      { throwOnError: true }) as { ticket_type: string | null }[];
      const unique = [...new Set((data ?? []).map((r) => r.ticket_type).filter(Boolean))] as string[];
      unique.sort((a, b) => a.localeCompare(b, "pt-BR"));
      return unique;
    },
  });
}
